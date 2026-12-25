const googleOAuthConfig = require('../config/googleOAuth');
const User = require('../models/User');

class GoogleOAuthService {
  /**
   * Create or update user from Google OAuth data
   */
  static async createOrUpdateUser(googleUserData, isSignUp = false) {
    const { googleId, email, name, picture, emailVerified } = googleUserData;

    try {
      // Check if user exists
      let user = await User.findOne({
        $or: [
          { googleId: googleId },
          { email: email, authProvider: 'google' }
        ]
      });

      if (user) {
        if (isSignUp) {
          throw new Error('User already exists with this Google account');
        }
        
        // Update existing user
        user.name = name;
        user.profilePicture = picture;
        user.lastLoginAt = new Date();
        
        // Set Google ID if not already set
        if (!user.googleId) {
          user.googleId = googleId;
        }
        
        await user.save();
        return user;
      }

      if (!isSignUp) {
        throw new Error('No account found with this Google account');
      }

      // Check if user exists with same email but different auth provider
      const existingEmailUser = await User.findOne({ 
        email: email, 
        authProvider: 'local' 
      });

      if (existingEmailUser) {
        throw new Error('An account with this email already exists with local authentication');
      }

      // Create new user
      user = await User.create({
        name,
        email,
        googleId,
        authProvider: 'google',
        isVerified: emailVerified || true,
        profilePicture: picture,
        lastLoginAt: new Date()
      });

      return user;

    } catch (error) {
      throw error;
    }
  }

  /**
   * Validate Google token and extract user data
   */
  static async validateToken(token) {
    try {
      if (!googleOAuthConfig.isEnabled()) {
        throw new Error('Google OAuth is not configured');
      }

      const client = googleOAuthConfig.getClient();
      
      const ticket = await client.verifyIdToken({
        idToken: token,
        audience: googleOAuthConfig.clientId
      });

      const payload = ticket.getPayload();
      
      return {
        googleId: payload.sub,
        email: payload.email,
        name: payload.name,
        picture: payload.picture,
        emailVerified: payload.email_verified
      };

    } catch (error) {
      if (error.message.includes('Token used too late') || error.message.includes('Token expired')) {
        throw new Error('Google token has expired');
      }
      
      if (error.message.includes('Invalid token')) {
        throw new Error('Invalid Google token');
      }
      
      throw new Error('Failed to validate Google token');
    }
  }

  /**
   * Exchange authorization code for tokens and validate
   */
  static async validateAuthCode(code) {
    try {
      if (!googleOAuthConfig.isEnabled()) {
        throw new Error('Google OAuth is not configured');
      }

      const client = googleOAuthConfig.getClient();
      
      // Exchange authorization code for tokens
      const { tokens } = await client.getToken(code);
      
      // Verify the ID token
      const ticket = await client.verifyIdToken({
        idToken: tokens.id_token,
        audience: googleOAuthConfig.clientId
      });

      const payload = ticket.getPayload();
      
      return {
        googleId: payload.sub,
        email: payload.email,
        name: payload.name,
        picture: payload.picture,
        emailVerified: payload.email_verified,
        tokens: tokens
      };

    } catch (error) {
      if (error.message.includes('invalid_grant')) {
        throw new Error('Invalid or expired authorization code');
      }
      
      throw new Error('Failed to validate Google authorization code');
    }
  }

  /**
   * Link Google account to existing user
   */
  static async linkGoogleAccount(userId, googleUserData) {
    try {
      const { googleId, email, picture } = googleUserData;

      // Get current user
      const user = await User.findById(userId);
      if (!user) {
        throw new Error('User not found');
      }

      // Check if Google account is already linked to another user
      const existingGoogleUser = await User.findOne({ 
        googleId: googleId,
        _id: { $ne: userId }
      });

      if (existingGoogleUser) {
        throw new Error('This Google account is already linked to another user');
      }

      // Check if the email matches
      if (user.email !== email) {
        throw new Error('Google account email does not match your current account email');
      }

      // Link Google account
      user.googleId = googleId;
      user.profilePicture = picture || user.profilePicture;
      await user.save();

      return user;

    } catch (error) {
      throw error;
    }
  }

  /**
   * Check if Google OAuth is properly configured
   */
  static isConfigured() {
    return googleOAuthConfig.isEnabled();
  }

  /**
   * Get Google OAuth authorization URL
   */
  static getAuthUrl() {
    if (!googleOAuthConfig.isEnabled()) {
      throw new Error('Google OAuth is not configured');
    }
    
    return googleOAuthConfig.getAuthUrl();
  }
}

module.exports = GoogleOAuthService;