const { OAuth2Client } = require('google-auth-library');

class GoogleOAuthConfig {
  constructor() {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;

    if (!clientId || !clientSecret) {
      console.warn('Google OAuth credentials not configured. Google authentication will not be available.');
      this.isConfigured = false;
      return;
    }

    this.isConfigured = true;
    this.clientId = clientId;
    this.clientSecret = clientSecret;
    this.tokenVerifier = new OAuth2Client(clientId, clientSecret);
  }

  isEnabled() {
    return this.isConfigured;
  }

  createOAuthClient(redirectUri) {
    if (!this.isConfigured) {
      throw new Error('Google OAuth is not properly configured');
    }
    return new OAuth2Client(this.clientId, this.clientSecret, redirectUri);
  }

  async verifyIdToken(idToken) {
    if (!this.isConfigured) {
      throw new Error('Google OAuth is not properly configured');
    }
    return this.tokenVerifier.verifyIdToken({
      idToken,
      audience: this.clientId,
    });
  }

  getAuthUrl(redirectUri, scopes = ['openid', 'email', 'profile']) {
    if (!this.isConfigured) {
      throw new Error('Google OAuth is not properly configured');
    }

    const client = this.createOAuthClient(redirectUri);
    return client.generateAuthUrl({
      access_type: 'offline',
      scope: scopes,
      include_granted_scopes: true,
    });
  }
}

function redirectsMatch(configRedirect, incomingRedirect) {
  if (!configRedirect || !incomingRedirect) {
    return false;
  }

  if (configRedirect === incomingRedirect) {
    return true;
  }

  // Native redirects often look like <client-id>:/oauthredirect. Allow prefix matching.
  return incomingRedirect.startsWith(configRedirect) || configRedirect.startsWith(incomingRedirect);
}

module.exports = new GoogleOAuthConfig();