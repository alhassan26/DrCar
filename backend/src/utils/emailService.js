const nodemailer = require('nodemailer');
const { Resend } = require('resend');

const defaultResendFrom = process.env.RESEND_DEFAULT_FROM || 'onboarding@resend.dev';

const escapeHtml = (value = '') =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const buildEmailTemplate = ({
  primaryColor,
  heading,
  subtitle,
  actionHtml,
  reminderHtml,
  supportHtml,
  preheader
}) => {
  const alphaPrimary = primaryColor?.length === 7 ? `${primaryColor}1a` : 'rgba(0,0,0,0.05)';
  const currentYear = new Date().getFullYear();

  return `
    <!DOCTYPE html>
    <html lang="en">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>${heading}</title>
        <style>
          :root {
            color-scheme: light;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen,
              Ubuntu, Cantarell, 'Open Sans', 'Helvetica Neue', sans-serif;
          }
          body {
            margin: 0;
            padding: 0;
            background: #f6f7fb;
            color: #111827;
          }
          .wrapper {
            width: 100%;
            padding: 32px 16px;
            box-sizing: border-box;
          }
          .preheader {
            display: none;
            font-size: 1px;
            color: #f6f7fb;
            line-height: 1px;
            max-height: 0;
            max-width: 0;
            opacity: 0;
            overflow: hidden;
          }
          .card {
            max-width: 560px;
            margin: 0 auto;
            background: #ffffff;
            border-radius: 16px;
            padding: 36px 32px;
            box-shadow: 0 18px 42px rgba(17, 24, 39, 0.12);
            border-top: 6px solid ${primaryColor};
          }
          .logo {
            font-size: 14px;
            font-weight: 700;
            letter-spacing: 0.18em;
            text-transform: uppercase;
            color: ${primaryColor};
            margin-bottom: 12px;
          }
          h1 {
            margin: 12px 0;
            font-size: 26px;
            line-height: 1.25;
          }
          .subtitle {
            margin: 0 0 24px;
            color: #4b5563;
            line-height: 1.6;
            font-size: 16px;
          }
          .code {
            display: inline-block;
            margin: 16px auto 12px;
            padding: 18px 36px;
            font-size: 32px;
            letter-spacing: 12px;
            font-weight: 700;
            background: ${alphaPrimary};
            border-radius: 14px;
            color: ${primaryColor};
          }
          .button {
            display: inline-block;
            margin-top: 16px;
            padding: 16px 32px;
            background: ${primaryColor};
            color: #ffffff !important;
            text-decoration: none;
            border-radius: 14px;
            font-weight: 600;
            font-size: 16px;
          }
          .button:hover {
            opacity: 0.92;
          }
          .muted {
            margin-top: 12px;
            color: #6b7280;
            font-size: 14px;
            line-height: 1.6;
          }
          .link-block {
            margin-top: 16px;
            padding: 14px 18px;
            border-radius: 12px;
            background: ${alphaPrimary};
            color: ${primaryColor};
            word-break: break-all;
            font-size: 13px;
          }
          .support {
            margin-top: 28px;
            font-size: 13px;
            color: #4b5563;
            line-height: 1.6;
          }
          .footer {
            margin-top: 36px;
            font-size: 12px;
            color: #9ca3af;
            text-transform: uppercase;
            letter-spacing: 0.08em;
          }
          @media (prefers-color-scheme: dark) {
            body {
              background: #0f172a;
              color: #f8fafc;
            }
            .card {
              background: #111827;
              box-shadow: 0 18px 44px rgba(15, 23, 42, 0.6);
            }
            .subtitle,
            .muted,
            .support {
              color: #cbd5f5;
            }
            .link-block {
              color: ${primaryColor};
            }
            .footer {
              color: #94a3b8;
            }
          }
        </style>
      </head>
      <body>
        <div class="preheader">${preheader || ''}</div>
        <div class="wrapper">
          <div class="card">
            <div class="logo">Car Show App</div>
            <h1>${heading}</h1>
            ${subtitle ? `<p class="subtitle">${subtitle}</p>` : ''}
            ${actionHtml || ''}
            ${reminderHtml || ''}
            ${supportHtml || '<p class="support">If you have any questions, just reply to this email — we\'re here to help.</p>'}
            <div class="footer">&copy; ${currentYear} Car Show App</div>
          </div>
        </div>
      </body>
    </html>
  `;
};

class EmailService {
  constructor() {
    // Gmail SMTP configuration (optimized for production)
    this.emailProvider = (process.env.EMAIL_PROVIDER || 'auto').toLowerCase(); // 'gmail' | 'resend' | 'auto'
    this.resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;
    
    const host = process.env.SMTP_HOST || 'smtp.gmail.com';
    const secure = String(process.env.SMTP_SECURE || '').toLowerCase() === 'true' ? true : false;
    const defaultPort = secure ? 465 : 587;
    const port = parseInt(process.env.SMTP_PORT || String(defaultPort), 10);
    const requireTLS = String(process.env.SMTP_REQUIRE_TLS || 'true').toLowerCase() === 'true';

    const auth = {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS
    };

    this.isGmailHost = host.includes('gmail.com');

    const rawEmailFrom = (process.env.EMAIL_FROM || '').trim();
    const isGmailFrom = /@(gmail|googlemail)\.com$/i.test(rawEmailFrom);
    const shouldUseResendDefault =
      this.resend &&
      (
        this.emailProvider === 'resend' ||
        (this.emailProvider === 'auto' && (!rawEmailFrom || isGmailFrom))
      );
    this.resendFrom = shouldUseResendDefault ? defaultResendFrom : (rawEmailFrom || defaultResendFrom);

    this.defaultTransportOptions = {
      host,
      port,
      secure, // true -> 465, false -> STARTTLS on 587
      requireTLS,
      auth,
      // Enhanced configuration for better reliability
      connectionTimeout: 30000, // 30 seconds for production
      greetingTimeout: 10000, // 10 seconds
      socketTimeout: 30000, // 30 seconds
      pool: true, // Use connection pooling
      maxConnections: 5, // Max concurrent connections
      maxMessages: 100, // Max messages per connection
      rateDelta: 1000, // 1 second between messages
      rateLimit: 5 // Max 5 messages per rateDelta
    };

    this.alternateTransportOptions = this.isGmailHost
      ? {
          ...this.defaultTransportOptions,
          port: 465,
          secure: true,
          requireTLS: false,
          pool: false, // disable pooling for fallback
          connectionTimeout: 45000,
          socketTimeout: 45000
        }
      : null;

    this.currentTransportOptions = this.defaultTransportOptions;
    this.transporter = nodemailer.createTransport(this.currentTransportOptions);

    console.log('📧 EmailService initialized with:', {
      provider: this.emailProvider,
      hasResend: Boolean(this.resend),
      configuredEmailFrom: rawEmailFrom || '(not set)',
      resolvedResendFrom: this.resendFrom || '(not set)',
      smtpHost: host,
      smtpPort: port,
      usingGmailHost: this.isGmailHost
    });
  }

  async sendWithTransport(mailOptions) {
    try {
      const result = await this.transporter.sendMail(mailOptions);
      return result;
    } catch (error) {
      // Gmail sometimes times out on STARTTLS; fall back to SSL/465 without pooling
      if (
        error?.code === 'ETIMEDOUT' &&
        this.alternateTransportOptions &&
        this.currentTransportOptions !== this.alternateTransportOptions
      ) {
        console.warn('⏱ Gmail timeout detected. Retrying with SSL/465 fallback (no pooling).');
        this.currentTransportOptions = this.alternateTransportOptions;
        this.transporter = nodemailer.createTransport(this.currentTransportOptions);
        const retryResult = await this.transporter.sendMail(mailOptions);
        return retryResult;
      }
      throw error;
    }
  }

  async sendWithResend({ to, subject, html, text }) {
    if (!this.resend) {
      throw new Error('Resend not configured');
    }
    const fallbackFrom = this.resendFrom || defaultResendFrom;
    console.log('📨 Sending email via Resend', { to, from: fallbackFrom, subject });
    const payload = {
      from: fallbackFrom,
      to,
      subject,
      html,
      ...(text ? { text } : {})
    };
    const { data, error } = await this.resend.emails.send(payload);
    if (error) {
      throw error;
    }
    return { id: data?.id || 'resend-message' };
  }

  async sendVerificationEmail(email, verificationCode) {
    const htmlBody = this.getVerificationEmailTemplate(verificationCode);
    const textBody = this.getVerificationEmailPlainText(verificationCode);
    const mailOptions = {
      from: process.env.EMAIL_FROM || process.env.EMAIL_USER,
      to: email,
      subject: 'Verify Your Email - Car Show App',
      html: htmlBody,
      text: textBody,
      headers: {
        'X-Entity-Ref-ID': `verify-${Date.now()}`,
        'X-Transactional': 'true'
      }
    };
    if (process.env.EMAIL_REPLY_TO) {
      mailOptions.replyTo = process.env.EMAIL_REPLY_TO;
    }

    try {
      // If explicitly set to Resend, use it
      if (this.emailProvider === 'resend' && this.resend) {
        const result = await this.sendWithResend({ to: email, subject: mailOptions.subject, html: mailOptions.html, text: mailOptions.text });
        console.log(`Verification email sent via Resend to ${email}:`, result.id);
        return { success: true, messageId: result.id };
      }
      const result = await this.sendWithTransport(mailOptions);
      console.log(`Verification email sent to ${email}:`, result.messageId);
      return { success: true, messageId: result.messageId };
    } catch (error) {
      console.error('Error sending verification email:', error);
      // Fallback to Resend when configured
      if (this.resend && this.emailProvider !== 'gmail') {
        try {
          const result = await this.sendWithResend({ to: email, subject: mailOptions.subject, html: mailOptions.html });
          console.log(`Verification email sent via Resend to ${email}:`, result.id);
          return { success: true, messageId: result.id };
        } catch (resendErr) {
          console.error('Resend fallback failed:', resendErr);
        }
      }
      
      // Provide helpful error messages for Gmail production issues
      if (error.code === 'EAUTH') {
        console.error('🔑 Gmail authentication failed. Check your EMAIL_USER and EMAIL_PASS.');
        console.error('📧 Make sure 2FA is enabled and you\'re using an App Password.');
        throw new Error('Gmail authentication failed. Please check your credentials.');
      } else if (error.code === 'ETIMEDOUT') {
        console.error('⏰ Gmail SMTP connection timed out. This may be a network issue.');
        throw new Error('Email service temporarily unavailable. Please try again.');
      } else if (error.responseCode === 535) {
        console.error('🚫 Gmail rejected credentials. Generate a new App Password.');
        throw new Error('Invalid email credentials. Please update your App Password.');
      }
      
      throw new Error('Failed to send verification email');
    }
  }

  async sendPasswordResetEmail(email, resetToken) {
    // Dynamic base URL for different environments
    const baseUrl = (process.env.BACKEND_URL || `http://localhost:${process.env.PORT || 5000}`).replace(/\/$/, '');
    
    const resetUrl = `${baseUrl}/api/auth/reset-redirect/${resetToken}`;
    
    const htmlBody = this.getPasswordResetEmailTemplate(resetUrl);
    const textBody = this.getPasswordResetEmailPlainText(resetUrl);
    const mailOptions = {
      from: process.env.EMAIL_FROM || process.env.EMAIL_USER,
      to: email,
      subject: 'Password Reset - Car Show App',
      html: htmlBody,
      text: textBody,
      headers: {
        'X-Entity-Ref-ID': `reset-${Date.now()}`,
        'X-Transactional': 'true'
      }
    };
    if (process.env.EMAIL_REPLY_TO) {
      mailOptions.replyTo = process.env.EMAIL_REPLY_TO;
    }

    try {
      if (this.emailProvider === 'resend' && this.resend) {
        const result = await this.sendWithResend({ to: email, subject: mailOptions.subject, html: mailOptions.html, text: mailOptions.text });
        console.log(`Password reset email sent via Resend to ${email}:`, result.id);
        return { success: true, messageId: result.id };
      }
      const result = await this.sendWithTransport(mailOptions);
      console.log(`Password reset email sent to ${email}:`, result.messageId);
      return { success: true, messageId: result.messageId };
    } catch (error) {
      console.error('Error sending password reset email:', error);
      if (this.resend && this.emailProvider !== 'gmail') {
        try {
          const result = await this.sendWithResend({ to: email, subject: mailOptions.subject, html: mailOptions.html });
          console.log(`Password reset email sent via Resend to ${email}:`, result.id);
          return { success: true, messageId: result.id };
        } catch (resendErr) {
          console.error('Resend fallback failed:', resendErr);
        }
      }
      
      // Provide helpful error messages for Gmail production issues
      if (error.code === 'EAUTH') {
        console.error('🔑 Gmail authentication failed. Check your EMAIL_USER and EMAIL_PASS.');
        console.error('📧 Make sure 2FA is enabled and you\'re using an App Password.');
        throw new Error('Gmail authentication failed. Please check your credentials.');
      } else if (error.code === 'ETIMEDOUT') {
        console.error('⏰ Gmail SMTP connection timed out. This may be a network issue.');
        throw new Error('Email service temporarily unavailable. Please try again.');
      } else if (error.responseCode === 535) {
        console.error('🚫 Gmail rejected credentials. Generate a new App Password.');
        throw new Error('Invalid email credentials. Please update your App Password.');
      }
      
      throw new Error('Failed to send password reset email');
    }
  }

  getVerificationEmailTemplate(verificationCode) {
    const safeCode = escapeHtml(verificationCode || '');
    return buildEmailTemplate({
      primaryColor: '#1D4ED8',
      heading: 'Verify your email',
      subtitle: 'Use the verification code below to finish setting up your Car Show App account.',
      actionHtml: `<div class="code">${safeCode}</div>`,
      reminderHtml: '<p class="muted">This code expires in 10 minutes. If you did not request it, you can safely ignore this email.</p>',
      preheader: `Your Car Show App verification code is ${safeCode}.`
    });
  }

  getVerificationEmailPlainText(verificationCode) {
    const code = verificationCode || '';
    return [
      'Car Show App - Email Verification',
      '',
      'You recently attempted to create or sign in to your Car Show App account.',
      'Enter the verification code below within 10 minutes to continue:',
      '',
      `Verification Code: ${code}`,
      '',
      'If you did not request this code, you can safely ignore this message.',
      '',
      'Thanks,',
      'The Car Show App Team'
    ].join('\n');
  }

  getPasswordResetEmailTemplate(resetUrl) {
    const safeUrl = escapeHtml(resetUrl || '');
    return buildEmailTemplate({
      primaryColor: '#DC2626',
      heading: 'Reset your password',
      subtitle: 'We received a request to reset the password for your Car Show App account.',
      actionHtml: `
        <a class="button" href="${safeUrl}" target="_blank" rel="noopener noreferrer">Reset Password</a>
        <div class="muted">This link expires in 1 hour for security.</div>
        <div class="muted">Can’t tap the button?</div>
        <div class="link-block">${safeUrl}</div>
      `,
      reminderHtml: '<p class="muted">If you did not request a password reset, you can safely ignore this email.</p>',
      preheader: 'Car Show App password reset instructions.'
    });
  }

  getPasswordResetEmailPlainText(resetUrl) {
    const url = resetUrl || '';
    return [
      'Car Show App - Password Reset',
      '',
      'We received a request to reset the password for your Car Show App account.',
      'Use the secure link below within 1 hour to choose a new password:',
      '',
      url,
      '',
      'If you did not request a password reset, you can ignore this message and your password will remain unchanged.',
      '',
      'Stay safe,',
      'The Car Show App Team'
    ].join('\n');
  }

  async testConnection() {
    try {
      if (this.emailProvider === 'resend' && this.resend) {
        console.log('Email service (Resend) ready');
        return true;
      }
      await this.transporter.verify();
      console.log('Email service (Gmail SMTP) connection verified successfully');
      return true;
    } catch (error) {
      console.error('Email service connection failed:', error);
      return false;
    }
  }
}

module.exports = new EmailService();