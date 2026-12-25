const crypto = require('crypto');
const emailService = require('./emailService');

class VerificationService {
  /**
   * Generate a 6-digit verification code
   * @returns {string} 6-digit verification code
   */
  generateVerificationCode() {
    return Math.floor(100000 + Math.random() * 900000).toString();
  }

  /**
   * Generate verification code expiration time (10 minutes from now)
   * @returns {Date} Expiration date
   */
  generateCodeExpiration() {
    const expiration = new Date();
    expiration.setMinutes(expiration.getMinutes() + 10);
    return expiration;
  }

  /**
   * Send verification email with code
   * @param {string} email - User's email address
   * @param {string} verificationCode - 6-digit verification code
   * @returns {Promise<Object>} Result of email sending
   */
  async sendVerificationEmail(email, verificationCode) {
    try {
      const result = await emailService.sendVerificationEmail(email, verificationCode);
      console.log(`Verification code sent to ${email}: ${verificationCode}`);
      return result;
    } catch (error) {
      console.error('Failed to send verification email:', error);
      throw error;
    }
  }

  /**
   * Validate verification code format
   * @param {string} code - Code to validate
   * @returns {boolean} True if code format is valid
   */
  isValidCodeFormat(code) {
    return /^\d{6}$/.test(code);
  }

  /**
   * Check if verification code has expired
   * @param {Date} expirationDate - Code expiration date
   * @returns {boolean} True if code has expired
   */
  isCodeExpired(expirationDate) {
    return new Date() > expirationDate;
  }

  /**
   * Generate secure password reset token
   * @returns {string} Secure random token
   */
  generateResetToken() {
    return crypto.randomBytes(32).toString('hex');
  }

  /**
   * Generate password reset token expiration (1 hour from now)
   * @returns {Date} Expiration date
   */
  generateResetTokenExpiration() {
    const expiration = new Date();
    expiration.setHours(expiration.getHours() + 1);
    return expiration;
  }

  /**
   * Send password reset email
   * @param {string} email - User's email address
   * @param {string} resetToken - Password reset token
   * @returns {Promise<Object>} Result of email sending
   */
  async sendPasswordResetEmail(email, resetToken) {
    try {
      const result = await emailService.sendPasswordResetEmail(email, resetToken);
      console.log(`Password reset email sent to ${email}`);
      return result;
    } catch (error) {
      console.error('Failed to send password reset email:', error);
      throw error;
    }
  }

  /**
   * Clean up expired verification codes from database
   * This should be called periodically to maintain database cleanliness
   */
  async cleanupExpiredCodes() {
    try {
      const User = require('../models/User');
      const result = await User.updateMany(
        {
          verificationCodeExpires: { $lt: new Date() },
          verificationCode: { $exists: true }
        },
        {
          $unset: {
            verificationCode: 1,
            verificationCodeExpires: 1
          }
        }
      );
      
      if (result.modifiedCount > 0) {
        console.log(`Cleaned up ${result.modifiedCount} expired verification codes`);
      }
      
      return result;
    } catch (error) {
      console.error('Error cleaning up expired verification codes:', error);
      throw error;
    }
  }

  /**
   * Clean up expired password reset tokens from database
   */
  async cleanupExpiredResetTokens() {
    try {
      const User = require('../models/User');
      const result = await User.updateMany(
        {
          resetPasswordExpire: { $lt: new Date() },
          resetPasswordToken: { $exists: true }
        },
        {
          $unset: {
            resetPasswordToken: 1,
            resetPasswordExpire: 1
          }
        }
      );
      
      if (result.modifiedCount > 0) {
        console.log(`Cleaned up ${result.modifiedCount} expired reset tokens`);
      }
      
      return result;
    } catch (error) {
      console.error('Error cleaning up expired reset tokens:', error);
      throw error;
    }
  }
}

module.exports = new VerificationService();