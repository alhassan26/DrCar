const emailService = require('../utils/emailService');

/**
 * Initialize email service and verify connection
 */
const initializeEmailService = async () => {
  try {
    const usingResend = process.env.EMAIL_PROVIDER === 'resend';
    const fromAddress = process.env.EMAIL_FROM || process.env.EMAIL_USER;
    const hasGmail = !!process.env.EMAIL_USER && !!process.env.EMAIL_PASS;
    const hasResend = !!process.env.RESEND_API_KEY && !!fromAddress;

    if (!hasGmail && !hasResend) {
      console.warn('⚠️  Email configuration missing (neither Gmail nor Resend fully configured). Email features will be disabled.');
      return false;
    }

    // Production Gmail configuration - always skip connection test to avoid cold start delays
    const isProduction = process.env.NODE_ENV === 'production';
    
    // If explicitly configured for Resend, use it
    if (usingResend && hasResend) {
      console.log('🔧 Using Resend email service');
      console.log('📧 Email configured with:', {
        provider: 'resend',
        from: process.env.EMAIL_FROM
      });
      // Resend does not require a connection test; mark as ready
      return true;
    }

    // Default to Gmail SMTP when available
    console.log('🔧 Using Gmail SMTP email service');
    console.log('📧 Email configured with:', {
      provider: 'gmail',
      user: process.env.EMAIL_USER,
      from: fromAddress
    });
    
    if (isProduction) {
      console.log('⚠️  Production mode: Skipping email connection test to prevent cold start delays.');
      return true; // Skip connection test in production
    }

    // Test email service connection with timeout for development
    const timeoutMs = 15000;
    
    const isConnected = await Promise.race([
      emailService.testConnection(),
      new Promise((_, reject) => 
        setTimeout(() => reject(new Error('Connection timeout')), timeoutMs)
      )
    ]);
    
    if (isConnected) {
      console.log('✅ Email service initialized successfully');
      return true;
    } else {
      console.error('❌ Email service connection failed');
      return false;
    }
  } catch (error) {
    console.error('❌ Email service connection failed:', error.message);
    
    // Provide helpful error messages for Gmail issues
    if (error.code === 'ETIMEDOUT' || error.message.includes('timeout')) {
      console.warn('⚠️  Gmail SMTP connection timed out. This is common on cloud hosting platforms.');
      console.warn('⚠️  Gmail troubleshooting steps:');
      console.warn('   • Make sure 2FA is enabled on your Gmail account');
      console.warn('   • Generate a new App Password (not your regular Gmail password)');
      console.warn('   • Check that EMAIL_USER and EMAIL_PASS are set correctly');
    } else if (error.code === 'EAUTH') {
      console.warn('⚠️  Gmail authentication failed:');
      console.warn('   • Verify EMAIL_USER is your correct Gmail address');
      console.warn('   • Verify EMAIL_PASS is your 16-character App Password');
      console.warn('   • Make sure 2FA is enabled on your Gmail account');
    }
    
    console.warn('⚠️  Continuing without email service. Email features will be disabled.');
    return false;
  }
};

/**
 * Check if email service is properly configured
 */
const isEmailConfigured = () => {
  const usingResend = process.env.EMAIL_PROVIDER === 'resend';
  const fromAddress = process.env.EMAIL_FROM || process.env.EMAIL_USER;
  const hasGmail = !!process.env.EMAIL_USER && !!process.env.EMAIL_PASS && !!fromAddress;
  const hasResend = !!process.env.RESEND_API_KEY && !!fromAddress && usingResend;
  return hasGmail || hasResend;
};

module.exports = {
  initializeEmailService,
  isEmailConfigured,
  emailService
};