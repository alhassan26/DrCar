const express = require('express');
const {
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
} = require('../controllers/authController');
const { protect, requireRole, adminOrOwner } = require('../middlewares/authMiddleware');
const rateLimit = require('express-rate-limit');
const { isAdmin, hasRole, canAccessResource } = require('../utils/roleUtils');

const router = express.Router();

// Rate limiting for auth endpoints
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many login attempts. Please try again later.' },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests. Please try again later.' },
});

router.post('/signup', authLimiter, signupValidation, signup);
router.post('/login', loginLimiter, loginValidation, login);
router.post('/logout', protect, logoutUser);
router.post('/refresh', refresh);
router.post('/verify', protect, verify);
router.post('/send-verification', protect, sendVerification);
router.post('/verify-email', authLimiter, verifyEmailValidation, verifyEmail);
router.post('/resend-verification', authLimiter, resendVerificationValidation, resendVerification);
router.post('/forgot-password', authLimiter, forgotPasswordValidation, forgotPassword);
router.post('/reset-password', authLimiter, resetPasswordValidation, resetPassword);

// Redirect page that opens app with reset password deep link (mobile-only)
router.get('/reset-redirect/:token', (req, res) => {
  const { token } = req.params;
  const encodedToken = encodeURIComponent(token);

  const nodeEnv = (process.env.NODE_ENV || '').toLowerCase();
  const isDev = nodeEnv === 'development' || nodeEnv === 'devolopment';

  const rawFrontend = (process.env.FRONTEND_URL || 'drcar://').trim();
  const normalizedFrontend = rawFrontend.endsWith('/') ? rawFrontend.slice(0, -1) : rawFrontend;
  const primaryDeepLink = `${normalizedFrontend}/reset-password?token=${encodedToken}`;
  const altDeepLink = `${normalizedFrontend}/(auth)/reset-password?token=${encodedToken}`;

  const devFrontend = (process.env.DEV_FRONTEND_URL || 'exp://localhost:8081').replace(/\/$/, '');
  const redirectTarget = isDev
    ? `${devFrontend}/--/(auth)/reset-password?token=${encodedToken}`
    : primaryDeepLink;

  const uniqueFallbacks = Array.from(new Set([primaryDeepLink, altDeepLink]));
  const fallbackLinksHtml = uniqueFallbacks
    .map((link) => `<li style="margin: 6px 0;"><a href="${link}" style="color:#1a1a2e; text-decoration:underline;">${link}</a></li>`)
    .join('');

  res.send(`
    <!DOCTYPE html>
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <meta http-equiv="refresh" content="0;url=${redirectTarget}" />
        <title>Redirecting to DR.Car...</title>
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background:#f6f7fb; margin:0; padding:0; color:#1a1a2e; }
          .card { max-width:520px; margin:40px auto; background:#ffffff; border-radius:16px; padding:32px 28px; box-shadow:0 12px 32px rgba(26,26,46,0.12); text-align:center; }
          .title { font-size:22px; margin-bottom:12px; font-weight:700; }
          .cta { display:inline-block; margin-top:18px; padding:14px 24px; background:#1a1a2e; color:#ffffff; border-radius:12px; text-decoration:none; font-weight:600; }
          .hint { font-size:13px; color:#6b7280; margin-top:22px; }
          .fallback { margin-top:18px; text-align:left; font-size:14px; }
          .fallback ul { padding-left:18px; margin:12px 0 0; }
        </style>
      </head>
      <body>
        <div class="card">
          <div class="title">Opening DR.Car…</div>
          <p>The app should open automatically. If not, tap the button below or choose one of the fallback links.</p>
          <a class="cta" href="${redirectTarget}">Open DR.Car</a>
          <div class="fallback">
            <strong>If nothing happens:</strong>
            <ul>
              ${fallbackLinksHtml}
            </ul>
          </div>
          <p class="hint">Make sure the DR.Car app is installed and that you are signed in on your device.</p>
        </div>
        <script>
          (function triggerDeepLink(attempts) {
            if (!attempts) return;
            try {
              window.location.href = '${redirectTarget}';
            } catch (err) {
              // swallow errors silently
            }
            setTimeout(function () {
              triggerDeepLink(attempts - 1);
            }, 200);
          })(6);
        </script>
      </body>
    </html>
  `);
});

router.post('/change-password', protect, changePasswordValidation, changePassword);
router.put('/profile', protect, updateProfile);
router.get('/profile', protect, (req, res) => {
  res.json({
    success: true,
    message: 'Profile retrieved successfully',
    user: {
      id: req.user._id,
      name: req.user.name,
      email: req.user.email,
      role: req.user.role,
      isVerified: req.user.isVerified,
      lastLoginAt: req.user.lastLoginAt
    }
  });
});
router.post('/push-token', protect, updatePushToken);

// Role testing endpoints
router.get('/role-test', protect, (req, res) => {
  res.json({
    success: true,
    message: 'Role utilities test',
    user: {
      id: req.user._id,
      name: req.user.name,
      email: req.user.email,
      role: req.user.role
    },
    roleChecks: {
      isAdmin: req.user.isAdmin(),
      isUser: req.user.isUser(),
      hasAdminRole: hasRole(req.user, 'admin'),
      hasUserRole: hasRole(req.user, 'user'),
      canAccessOwnResource: canAccessResource(req.user, req.user._id)
    }
  });
});

router.get('/admin-only-test', protect, requireRole('admin'), (req, res) => {
  res.json({
    success: true,
    message: 'Admin access confirmed',
    user: {
      id: req.user._id,
      name: req.user.name,
      role: req.user.role
    }
  });
});

// Google OAuth routes
router.use('/google', require('./googleAuth'));

module.exports = router;
