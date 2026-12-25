const express = require('express');
const router = express.Router();

const {
  googleSignUp,
  googleSignIn,
  getGoogleAuthUrl,
  googleCallback,
  linkGoogleAccount,
  googleTokenValidation,
  googleCodeValidation
} = require('../controllers/googleAuthController');

const { validateGoogleToken, validateGoogleAuthCode } = require('../middlewares/googleAuthMiddleware');
const { protect } = require('../middlewares/authMiddleware');

// @route   GET /api/auth/google/url
// @desc    Get Google OAuth authorization URL
// @access  Public
router.get('/url', getGoogleAuthUrl);

// @route   GET /api/auth/google/callback
// @desc    Handle Google OAuth callback
// @access  Public
router.get('/callback', googleCallback);

// @route   POST /api/auth/google/signup
// @desc    Sign up with Google OAuth token
// @access  Public
router.post('/signup', googleTokenValidation, validateGoogleToken, googleSignUp);

// @route   POST /api/auth/google/signin
// @desc    Sign in with Google OAuth token
// @access  Public
router.post('/signin', googleTokenValidation, validateGoogleToken, googleSignIn);

// @route   POST /api/auth/google/signup-code
// @desc    Sign up with Google OAuth authorization code
// @access  Public
router.post('/signup-code', googleCodeValidation, validateGoogleAuthCode, googleSignUp);

// @route   POST /api/auth/google/signin-code
// @desc    Sign in with Google OAuth authorization code
// @access  Public
router.post('/signin-code', googleCodeValidation, validateGoogleAuthCode, googleSignIn);

// @route   POST /api/auth/google/link
// @desc    Link Google account to existing user
// @access  Private
router.post('/link', protect, googleTokenValidation, validateGoogleToken, linkGoogleAccount);

module.exports = router;