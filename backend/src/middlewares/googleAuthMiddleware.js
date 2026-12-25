const googleOAuthConfig = require('../config/googleOAuth');

/**
 * Middleware to validate Google OAuth tokens
 */
const validateGoogleToken = async (req, res, next) => {
  try {
    const idToken = req.body.idToken || req.headers.authorization?.split(' ')[1];

    if (!idToken) {
      return res.status(400).json({
        success: false,
        message: 'Missing ID token',
      });
    }

    const ticket = await googleOAuthConfig.verifyIdToken(idToken);
    const payload = ticket.getPayload();

    req.googleUser = {
      id: payload.sub,
      googleId: payload.sub,
      email: payload.email,
      name: payload.name,
      picture: payload.picture,
      emailVerified: payload.email_verified,
    };

    next();
  } catch (error) {
    console.error('Google token validation error:', error);
    res.status(401).json({
      success: false,
      message: 'Invalid Google token',
      error: error.message,
    });
  }
};

const validateGoogleAuthCode = async (req, res, next) => {
  try {
    const { code, redirectUri, codeVerifier } = req.body;

    if (!code) {
      return res.status(400).json({
        success: false,
        message: 'Authorization code is required',
      });
    }

    if (!redirectUri) {
      return res.status(400).json({
        success: false,
        message: 'Redirect URI is required',
      });
    }

    console.log('[GoogleAuth][validateCode] Incoming payload', {
      hasCode: !!code,
      redirectUri,
      hasCodeVerifier: !!codeVerifier,
      codeVerifierLength: codeVerifier?.length,
    });

    const oauthClient = googleOAuthConfig.createOAuthClient(redirectUri);

    // Exchange authorization code for tokens
    const tokenRequestPayload = {
      code,
      redirect_uri: redirectUri,
      ...(codeVerifier ? { codeVerifier } : {}),
    };

    console.log('[GoogleAuth][validateCode] Token request payload', {
      hasCode: !!tokenRequestPayload.code,
      redirect_uri: tokenRequestPayload.redirect_uri,
      hasVerifier: !!tokenRequestPayload.codeVerifier,
      codeVerifierLength: tokenRequestPayload.codeVerifier?.length,
    });

    const { tokens } = await oauthClient.getToken(tokenRequestPayload);

    if (!tokens.id_token) {
      throw new Error('No ID token in response');
    }

    // Verify the ID token
    const ticket = await googleOAuthConfig.verifyIdToken(tokens.id_token);
    const payload = ticket.getPayload();

    req.googleUser = {
      id: payload.sub,
      googleId: payload.sub,
      email: payload.email,
      name: payload.name,
      picture: payload.picture,
      emailVerified: payload.email_verified,
    };

    req.tokens = tokens;
    next();
  } catch (error) {
    console.error('Google auth code validation error:', error);
    res.status(401).json({
      success: false,
      message: 'Invalid authorization code',
      error: error.message,
    });
  }
};

module.exports = {
  validateGoogleToken,
  validateGoogleAuthCode
};