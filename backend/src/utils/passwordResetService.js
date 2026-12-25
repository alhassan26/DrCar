const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const PasswordReset = require('../models/PasswordReset');
const User = require('../models/User');
const emailService = require('./emailService');

class PasswordResetService {
  /**
   * Generate a secure reset token
   * @returns {string} Secure random token
   */
  generateResetToken() {
    return crypto.randomBytes(32).toString('hex');
  }

  /**
   * Generate reset token expiration time (1 hour from now)
   * @returns {Date} Expiration date
   */
  generateTokenExpiration() {
    return new Date(Date.now() + 60 * 60 * 1000); // 1 hour
  }

  /**
   * Create a password reset request
   * @param {string} email - User's email address
   * @returns {Promise<Object>} Result object with success status and message
   */
  async createResetRequest(email) {
    try {
      // Find user by email
      const user = await User.findOne({ email });
      if (!user) {
        // Don't reveal if email exists or not for security
        return {
          success: true,
          message: 'If an account with that email exists, a password reset link has been sent.'
        };
      }

      // Generate reset token and expiration
      const resetToken = this.generateResetToken();
      const resetTokenExpires = this.generateTokenExpiration();

      // Delete any existing reset tokens for this user
      await PasswordReset.deleteMany({ userId: user._id });

      // Create new password reset record
      await PasswordReset.create({
        userId: user._id,
        resetToken,
        resetTokenExpires
      });

      // Send password reset email
      try {
        await emailService.sendPasswordResetEmail(email, resetToken);
      } catch (emailError) {
        console.error('Failed to send password reset email:', emailError);
        // Delete the reset token if email fails
        await PasswordReset.deleteOne({ resetToken });
        throw new Error('Failed to send password reset email');
      }

      return {
        success: true,
        message: 'If an account with that email exists, a password reset link has been sent.'
      };
    } catch (error) {
      console.error('Error creating password reset request:', error);
      throw error;
    }
  }

  /**
   * Validate a reset token and return associated user
   * @param {string} token - Reset token to validate
   * @returns {Promise<Object>} User object if token is valid
   */
  async validateResetToken(token) {
    try {
      console.log(`🔍 Validating reset token: ${token.substring(0, 10)}...`);
      
      // Find the password reset record with detailed logging
      const resetRecord = await PasswordReset.findOne({
        resetToken: token,
        used: false,
        resetTokenExpires: { $gt: new Date() }
      }).lean();

      if (!resetRecord) {
        console.log('❌ Reset token not found or expired');
        throw new Error('Invalid or expired reset token');
      }

      console.log(`✅ Found reset record for user ID: ${resetRecord.userId}`);

      const user = await User.findById(resetRecord.userId);
      if (!user) {
        console.error('❌ User referenced by reset token no longer exists. Cleaning up token.');
        await PasswordReset.deleteOne({ resetToken: token });
        throw new Error('The password reset link is invalid or the associated account no longer exists. Please request a new password reset.');
      }

      return user;
    } catch (error) {
      console.error('Error validating reset token:', error);
      throw error;
    }
  }

  /**
   * Reset user password using a valid token
   * @param {string} token - Reset token
   * @param {string} newPassword - New password
   * @returns {Promise<Object>} Result object with success status
   */
  async resetPassword(token, newPassword) {
    try {
      console.log(`🔄 Starting password reset process for token: ${token.substring(0, 10)}...`);
      
      // Validate the reset token
      const user = await this.validateResetToken(token);
      console.log(`✅ Token validated for user: ${user.email}`);

      // Update user password (use save() to trigger password hashing middleware)
      user.passwordHash = newPassword;
      // Explicitly mark the field as modified so the pre-save middleware runs
      user.markModified('passwordHash');
      
      console.log('💾 Saving user with new password...');
      // Save user with new password; if document disappeared, fall back to direct update
      try {
        await user.save();
        console.log('✅ User password updated successfully');
      } catch (saveError) {
        if (saveError?.name === 'DocumentNotFoundError') {
          console.warn('⚠️ User document missing during save. Attempting direct update.');
          const hashedPassword = await bcrypt.hash(newPassword, 8);
          const updateResult = await User.updateOne(
            { _id: user._id },
            { passwordHash: hashedPassword, lastPasswordChange: new Date() }
          );

          if (updateResult.modifiedCount === 0) {
            console.error('❌ Direct user update failed. Document not found.');
            throw new Error('The password reset link is invalid or the associated account no longer exists. Please request a new password reset.');
          }

          console.log('✅ User password updated via direct update fallback.');
        } else {
          throw saveError;
        }
      }
      
      // Mark token as used (cleanup job will delete it later) - use await for proper error handling
      try {
        await PasswordReset.updateOne({ resetToken: token }, { used: true });
        console.log('✅ Reset token marked as used');
      } catch (tokenUpdateError) {
        console.warn('Warning: Failed to mark token as used:', tokenUpdateError.message);
        // Don't fail the whole operation for this
      }

      console.log('🎉 Password reset completed successfully');
      return {
        success: true,
        message: 'Password has been reset successfully',
        user: {
          id: user._id,
          email: user.email,
          isVerified: user.isVerified
        }
      };
    } catch (error) {
      console.error('Error resetting password:', error);
      
      // Provide more specific error messages
      if (error.message.includes('User not found') || error.message.includes('User account not found')) {
        throw new Error('The password reset link is invalid or the associated account no longer exists. Please request a new password reset.');
      } else if (error.message.includes('Invalid or expired')) {
        throw new Error('The password reset link has expired or is invalid. Please request a new password reset.');
      } else if (error.message.includes('validation')) {
        throw new Error('The new password does not meet the required criteria. Please choose a stronger password.');
      }
      
      throw error;
    }
  }

  /**
   * Check if a reset token exists and is valid
   * @param {string} token - Reset token to check
   * @returns {Promise<boolean>} True if token is valid
   */
  async isTokenValid(token) {
    try {
      const resetRecord = await PasswordReset.findOne({
        resetToken: token,
        used: false,
        resetTokenExpires: { $gt: new Date() }
      });

      return !!resetRecord;
    } catch (error) {
      console.error('Error checking token validity:', error);
      return false;
    }
  }

  /**
   * Clean up expired reset tokens (called by cleanup job)
   * @returns {Promise<number>} Number of tokens cleaned up
   */
  async cleanupExpiredTokens() {
    try {
      const result = await PasswordReset.deleteMany({
        $or: [
          { resetTokenExpires: { $lt: new Date() } },
          { used: true }
        ]
      });

      return result.deletedCount;
    } catch (error) {
      console.error('Error cleaning up expired tokens:', error);
      throw error;
    }
  }
}

module.exports = new PasswordResetService();