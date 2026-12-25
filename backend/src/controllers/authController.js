const User = require('../models/User');
const { generateToken, logout } = require('../middlewares/authMiddleware');
const { body, validationResult } = require('express-validator');
const verificationService = require('../utils/verificationService');
const passwordResetService = require('../utils/passwordResetService');
const RefreshToken = require('../models/RefreshToken');
const crypto = require('crypto');

// Refresh token helpers
const hashRefreshToken = (token) => crypto.createHash('sha256').update(token).digest('hex');
const getRefreshTokenExpiry = () => {
  const days = parseInt(process.env.REFRESH_TOKEN_TTL_DAYS || '30', 10);
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
};

// @desc    Refresh access token (rotating refresh tokens)
// @route   POST /api/auth/refresh
// @access  Public
const refresh = async (req, res, next) => {
  try {
    const { refreshToken } = req.body || {};
    if (!refreshToken) {
      return res.status(400).json({ success: false, message: 'refreshToken is required' });
    }

    const tokenHash = hashRefreshToken(refreshToken);
    const existing = await RefreshToken.findOne({ tokenHash }).populate('user');
    if (!existing) {
      return res.status(401).json({ success: false, message: 'Invalid refresh token' });
    }
    if (existing.revokedAt) {
      return res.status(401).json({ success: false, message: 'Refresh token revoked' });
    }
    if (existing.expiresAt.getTime() < Date.now()) {
      return res.status(401).json({ success: false, message: 'Refresh token expired' });
    }
    if (!existing.user) {
      return res.status(401).json({ success: false, message: 'User not found' });
    }
    if (!existing.user.isVerified) {
      return res.status(403).json({ success: false, message: 'Email not verified' });
    }

    // Rotate refresh token
    const newPlain = crypto.randomBytes(64).toString('hex');
    const newHash = hashRefreshToken(newPlain);
    const expiresAt = getRefreshTokenExpiry();

    existing.revokedAt = new Date();
    existing.replacedByTokenHash = newHash;
    await existing.save();

    await RefreshToken.create({
      user: existing.user._id,
      tokenHash: newHash,
      expiresAt,
      createdByIp: req.ip,
    });

    const token = generateToken(existing.user._id, existing.user.role);

    return res.json({
      success: true,
      token,
      refreshToken: newPlain,
    });
  } catch (error) {
    console.error('Refresh token error:', error);
    return res.status(500).json({ success: false, message: 'Failed to refresh token' });
  }
};
const createRefreshToken = async (userId, ip) => {
  const plain = crypto.randomBytes(64).toString('hex');
  const tokenHash = hashRefreshToken(plain);
  const expiresAt = getRefreshTokenExpiry();
  await RefreshToken.create({ user: userId, tokenHash, expiresAt, createdByIp: ip });
  return plain;
};

// @desc    Register user
// @route   POST /api/auth/signup
// @access  Public
const signup = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const { name, email, password } = req.body;

    // Check if user exists
    const userExists = await User.findOne({ email });
    if (userExists) {
      // If user exists but is not verified, allow them to proceed with verification
      if (!userExists.isVerified) {
        // Update user info and generate new verification code
        const verificationCode = verificationService.generateVerificationCode();
        const verificationCodeExpires = verificationService.generateCodeExpiration();
        
        userExists.name = name; // Update name in case it changed
        userExists.passwordHash = password; // Update password in case it changed
        userExists.verificationCode = verificationCode;
        userExists.verificationCodeExpires = verificationCodeExpires;
        await userExists.save();

        // Send verification email
        try {
          await verificationService.sendVerificationEmail(email, verificationCode);
        } catch (emailError) {
          console.error('Failed to send verification email:', emailError);
          // Continue with registration even if email fails
        }

        // Generate token
        const token = generateToken(userExists._id, userExists.role);

        return res.status(200).json({
          success: true,
          message: 'Account found but not verified. Please check your email for verification code.',
          token,
          user: {
            id: userExists._id,
            name: userExists.name,
            email: userExists.email,
            role: userExists.role,
            isVerified: userExists.isVerified
          }
        });
      } else {
        // User exists and is verified
        return res.status(400).json({
          success: false,
          message: 'User already exists and is verified. Please login instead.'
        });
      }
    }

    // Generate verification code and expiration for new user
    const verificationCode = verificationService.generateVerificationCode();
    const verificationCodeExpires = verificationService.generateCodeExpiration();

    // Create new user
    const user = await User.create({
      name,
      email,
      passwordHash: password,
      verificationCode,
      verificationCodeExpires
    });

    // Send verification email
    try {
      await verificationService.sendVerificationEmail(email, verificationCode);
    } catch (emailError) {
      console.error('Failed to send verification email:', emailError);
      // Continue with registration even if email fails
    }

    // Generate tokens
    const token = generateToken(user._id, user.role);
    const refreshToken = await createRefreshToken(user._id, req.ip);

    res.status(201).json({
      success: true,
      message: 'User registered successfully. Please check your email for verification code.',
      token,
      refreshToken,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        isVerified: user.isVerified
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Login user
// @route   POST /api/auth/login
// @access  Public
const login = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const { email, password } = req.body;

    // Check for user
    const user = await User.findOne({ email }).select('+passwordHash');
    if (!user || !(await user.matchPassword(password))) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials'
      });
    }

    // Check if email is verified (requirement 1.5)
    if (!user.isVerified) {
      return res.status(403).json({
        success: false,
        message: 'Please verify your email before logging in',
        requiresVerification: true,
        email: user.email
      });
    }

    // Update last login time
    user.lastLoginAt = new Date();
    await user.save();

    // Generate tokens
    const token = generateToken(user._id, user.role);
    const refreshToken = await createRefreshToken(user._id, req.ip);

    res.json({
      success: true,
      message: 'Login successful',
      token,
      refreshToken,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        isVerified: user.isVerified
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Verify user email
// @route   POST /api/auth/verify
// @access  Private
const verify = async (req, res, next) => {
  try {
    const { verificationCode } = req.body;

    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    if (user.verificationCode !== verificationCode) {
      return res.status(400).json({
        success: false,
        message: 'Invalid verification code'
      });
    }

    user.isVerified = true;
    user.verificationCode = undefined;
    await user.save();

    res.json({
      success: true,
      message: 'Email verified successfully',
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        isVerified: user.isVerified
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Send verification code to user email
// @route   POST /api/auth/send-verification
// @access  Private
const sendVerification = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    if (user.isVerified) {
      return res.status(400).json({
        success: false,
        message: 'Email is already verified'
      });
    }

    // Generate new verification code and expiration
    const verificationCode = verificationService.generateVerificationCode();
    const verificationCodeExpires = verificationService.generateCodeExpiration();

    // Update user with new verification code
    user.verificationCode = verificationCode;
    user.verificationCodeExpires = verificationCodeExpires;
    await user.save();

    // Send verification email
    try {
      await verificationService.sendVerificationEmail(user.email, verificationCode);
      
      res.json({
        success: true,
        message: 'Verification code sent to your email'
      });
    } catch (emailError) {
      console.error('Failed to send verification email:', emailError);
      res.status(500).json({
        success: false,
        message: 'Failed to send verification email. Please try again.'
      });
    }
  } catch (error) {
    next(error);
  }
};

// @desc    Verify email with code
// @route   POST /api/auth/verify-email
// @access  Public (can be used with email/code instead of requiring auth)
const verifyEmail = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const { email, verificationCode } = req.body;

    // Find user by email
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    if (user.isVerified) {
      return res.status(400).json({
        success: false,
        message: 'Email is already verified'
      });
    }

    // Check if verification code exists
    if (!user.verificationCode) {
      return res.status(400).json({
        success: false,
        message: 'No verification code found. Please request a new one.'
      });
    }

    // Check if verification code has expired
    if (verificationService.isCodeExpired(user.verificationCodeExpires)) {
      return res.status(400).json({
        success: false,
        message: 'Verification code has expired. Please request a new one.'
      });
    }

    // Validate verification code
    if (user.verificationCode !== verificationCode) {
      return res.status(400).json({
        success: false,
        message: 'Invalid verification code'
      });
    }

    // Mark user as verified and clear verification code
    user.isVerified = true;
    user.verificationCode = undefined;
    user.verificationCodeExpires = undefined;
    await user.save();

    res.json({
      success: true,
      message: 'Email verified successfully',
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        isVerified: user.isVerified
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Send verification code to unverified user (public endpoint)
// @route   POST /api/auth/resend-verification
// @access  Public
const resendVerification = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const { email } = req.body;

    // Find user by email
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    if (user.isVerified) {
      return res.status(400).json({
        success: false,
        message: 'Email is already verified'
      });
    }

    // Generate new verification code and expiration
    const verificationCode = verificationService.generateVerificationCode();
    const verificationCodeExpires = verificationService.generateCodeExpiration();

    // Update user with new verification code
    user.verificationCode = verificationCode;
    user.verificationCodeExpires = verificationCodeExpires;
    await user.save();

    // Send verification email
    try {
      await verificationService.sendVerificationEmail(user.email, verificationCode);
      
      res.json({
        success: true,
        message: 'Verification code sent to your email'
      });
    } catch (emailError) {
      console.error('Failed to send verification email:', emailError);
      res.status(500).json({
        success: false,
        message: 'Failed to send verification email. Please try again.'
      });
    }
  } catch (error) {
    next(error);
  }
};

// @desc    Request password reset
// @route   POST /api/auth/forgot-password
// @access  Public
const forgotPassword = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const { email } = req.body;

    const result = await passwordResetService.createResetRequest(email);

    res.json({
      success: result.success,
      message: result.message
    });
  } catch (error) {
    console.error('Forgot password error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to process password reset request. Please try again.'
    });
  }
};

// @desc    Reset password with token
// @route   POST /api/auth/reset-password
// @access  Public
const resetPassword = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const { token, newPassword } = req.body;

    const result = await passwordResetService.resetPassword(token, newPassword);

    res.json({
      success: result.success,
      message: result.message
    });
  } catch (error) {
    console.error('Reset password error:', error);
    
    // Handle different types of reset password errors
    if (error.message === 'Invalid or expired reset token') {
      return res.status(400).json({
        success: false,
        message: 'Invalid or expired reset token. Please request a new password reset.'
      });
    }
    
    if (error.message.includes('User account not found') || error.message.includes('associated account')) {
      return res.status(400).json({
        success: false,
        message: 'This password reset link is no longer valid. The associated account may have been deleted. Please create a new account or contact support.'
      });
    }
    
    if (error.message.includes('expired') || error.message.includes('invalid')) {
      return res.status(400).json({
        success: false,
        message: 'The password reset link has expired or is invalid. Please request a new password reset.'
      });
    }
    
    if (error.message.includes('validation') || error.message.includes('password')) {
      return res.status(400).json({
        success: false,
        message: 'The new password does not meet the required criteria. Please choose a stronger password.'
      });
    }

    res.status(500).json({
      success: false,
      message: 'Failed to reset password. Please try again.'
    });
  }
};

// @desc    Update user profile
// @route   PUT /api/auth/profile
// @access  Private
const updateProfile = async (req, res, next) => {
  try {
    const { name, email } = req.body;

    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Check if email is already taken by another user
    if (email && email !== user.email) {
      const emailExists = await User.findOne({ email, _id: { $ne: user._id } });
      if (emailExists) {
        return res.status(400).json({
          success: false,
          message: 'Email already in use'
        });
      }
    }

    // Update fields
    if (name) user.name = name;
    if (email) user.email = email;

    await user.save();

    res.json({
      success: true,
      message: 'Profile updated successfully',
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        isVerified: user.isVerified
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update push token
// @route   POST /api/auth/push-token
// @access  Private
const updatePushToken = async (req, res, next) => {
  try {
    const { pushToken } = req.body;

    if (!pushToken) {
      return res.status(400).json({
        success: false,
        message: 'Push token is required'
      });
    }

    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    user.pushToken = pushToken;
    await user.save();

    res.json({
      success: true,
      message: 'Push token updated successfully'
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Change user password
// @route   POST /api/auth/change-password
// @access  Private
const changePassword = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const { newPassword, confirmPassword } = req.body;

    // Check if passwords match
    if (newPassword !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: 'New password and confirm password do not match'
      });
    }

    // Find user and include passwordHash for verification
    const user = await User.findById(req.user.id).select('+passwordHash');
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Update password (the passwordHash setter in the User model will handle hashing)
    user.passwordHash = newPassword;
    await user.save();

    res.json({
      success: true,
      message: 'Password changed successfully'
    });
  } catch (error) {
    console.error('Change password error:', error);
    next(error);
  }
};

// @desc    Logout user (blacklist token)
// @route   POST /api/auth/logout
// @access  Private
const logoutUser = async (req, res, next) => {
  try {
    // Optionally revoke refresh tokens
    const { refreshToken, allDevices } = req.body || {};
    let revokedCount = 0;
    try {
      if (refreshToken) {
        const tokenHash = hashRefreshToken(refreshToken);
        const result = await RefreshToken.updateOne(
          { user: req.user._id, tokenHash, revokedAt: { $exists: false } },
          { $set: { revokedAt: new Date() } }
        );
        revokedCount = result.modifiedCount || result.nModified || 0;
      } else if (req.user && (allDevices === true || allDevices === undefined)) {
        const result = await RefreshToken.updateMany(
          { user: req.user._id, revokedAt: { $exists: false } },
          { $set: { revokedAt: new Date() } }
        );
        revokedCount = result.modifiedCount || result.nModified || 0;
      }
    } catch (revErr) {
      console.warn('Refresh token revocation failed during logout:', revErr?.message);
    }

    // Blacklist the current access token
    try { await logout(req.token); } catch {}

    res.json({
      success: true,
      message: 'Logged out successfully',
      data: { revokedRefreshTokens: revokedCount }
    });
  } catch (error) {
    console.error('Logout error:', error);
    next(error);
  }
};

// Validation rules
const signupValidation = [
  body('name').trim().isLength({ min: 2, max: 50 }).withMessage('Name must be between 2-50 characters'),
  body('email').isEmail().normalizeEmail().withMessage('Please provide a valid email'),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters')
];

const loginValidation = [
  body('email').isEmail().normalizeEmail().withMessage('Please provide a valid email'),
  body('password').notEmpty().withMessage('Password is required')
];

const verifyEmailValidation = [
  body('email').isEmail().normalizeEmail().withMessage('Please provide a valid email'),
  body('verificationCode').isLength({ min: 6, max: 6 }).isNumeric().withMessage('Verification code must be 6 digits')
];

const resendVerificationValidation = [
  body('email').isEmail().normalizeEmail().withMessage('Please provide a valid email')
];

const forgotPasswordValidation = [
  body('email').isEmail().normalizeEmail().withMessage('Please provide a valid email')
];

const resetPasswordValidation = [
  body('token').notEmpty().withMessage('Reset token is required'),
  body('newPassword').isLength({ min: 6 }).withMessage('New password must be at least 6 characters')
];

const changePasswordValidation = [
  body('newPassword')
    .isLength({ min: 6 })
    .withMessage('New password must be at least 6 characters'),
  body('confirmPassword')
    .notEmpty()
    .withMessage('Confirm password is required')
    .custom((value, { req }) => {
      if (value !== req.body.newPassword) {
        throw new Error('Confirm password does not match new password');
      }
      return true;
    })
];

module.exports = {
  signup,
  login,
  verify,
  sendVerification,
  verifyEmail,
  resendVerification,
  forgotPassword,
  resetPassword,
  updateProfile,
  updatePushToken,
  changePassword,
  logoutUser,
  refresh,
  signupValidation,
  loginValidation,
  verifyEmailValidation,
  resendVerificationValidation,
  forgotPasswordValidation,
  resetPasswordValidation,
  changePasswordValidation
};
