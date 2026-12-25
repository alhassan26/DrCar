const { JWT } = require('google-auth-library');
const axios = require('axios');

class FcmService {
  constructor() {
    this.projectId = process.env.FIREBASE_PROJECT_ID;
    this.clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
    this.privateKey = (process.env.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n');
    this.messagingScope = 'https://www.googleapis.com/auth/firebase.messaging';

    if (!this.projectId || !this.clientEmail || !this.privateKey) {
      console.warn('⚠️ FCM credentials missing. Push notifications will not be sent.');
      this.disabled = true;
      return;
    }

    this.authClient = new JWT({
      email: this.clientEmail,
      key: this.privateKey,
      scopes: [this.messagingScope],
    });

    this.baseUrl = `https://fcm.googleapis.com/v1/projects/${this.projectId}/messages:send`;
    this.disabled = false;

    if (process.env.LOG_FCM_CREDS === 'true') {
      const preview = this.privateKey ? `${this.privateKey.slice(0, 40)}...` : 'undefined';
      console.log('[FCM] projectId:', this.projectId);
      console.log('[FCM] clientEmail:', this.clientEmail);
      console.log('[FCM] privateKey preview:', preview);
    }
  }

  async sendMulticast(tokens, notification, data = {}) {
    if (this.disabled) {
      console.warn('FCM service disabled. Skipping send.');
      return { sent: 0, errors: tokens.map(token => ({ token, error: 'FCM_DISABLED' })) };
    }

    if (!Array.isArray(tokens) || tokens.length === 0) {
      return { sent: 0, errors: [] };
    }

    const messages = tokens.map((token) => ({
      message: {
        token,
        notification,
        data: Object.entries(data || {}).reduce((acc, [key, value]) => {
          if (value !== undefined && value !== null) {
            acc[key] = String(value);
          }
          return acc;
        }, {}),
        android: {
          priority: 'high',
          notification: {
            sound: 'default',
            channelId: data.channelId || 'default',
            clickAction: data.clickAction || 'FLUTTER_NOTIFICATION_CLICK',
            imageUrl: data.imageUrl,
          },
        },
        apns: {
          payload: {
            aps: {
              sound: 'default',
              category: data.category,
            },
          },
        },
      },
    }));

    const errors = [];
    let sent = 0;

    for (const payload of messages) {
      try {
        const result = await this.sendMessage(payload);
        if (result?.name) {
          sent += 1;
        } else if (result?.error) {
          errors.push({ token: payload.message.token, error: result.error });
        }
      } catch (error) {
        errors.push({ token: payload.message.token, error: error?.message || 'UNKNOWN_ERROR' });
      }
    }

    return { sent, errors };
  }

  async sendMessage(payload) {
    try {
      const authToken = await this.getAccessToken();
      const response = await axios.post(this.baseUrl, payload, {
        headers: {
          Authorization: `Bearer ${authToken}`,
        },
      });

      if (response?.data?.name) {
        return response.data;
      }
      return { error: response?.data?.error?.message || 'UNKNOWN_RESPONSE' };
    } catch (error) {
      console.error('FCM sendMessage error:', error?.response?.data || error?.message || error);
      if (error?.response?.data?.error?.message) {
        return { error: error.response.data.error.message };
      }
      return { error: error?.message || 'UNKNOWN_ERROR' };
    }
  }

  async getAccessToken() {
    const tokens = await this.authClient.authorize();
    return tokens?.access_token || tokens?.token || null;
  }
}

module.exports = new FcmService();
