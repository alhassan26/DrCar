const verificationService = require('./verificationService');
const passwordResetService = require('./passwordResetService');

/**
 * Start periodic cleanup jobs for expired codes and tokens
 */
const startCleanupJobs = () => {
  // Clean up expired verification codes every 30 minutes
  const verificationCleanupInterval = setInterval(async () => {
    try {
      await verificationService.cleanupExpiredCodes();
    } catch (error) {
      console.error('Verification code cleanup job failed:', error);
    }
  }, 30 * 60 * 1000); // 30 minutes

  // Clean up expired reset tokens every hour
  const resetTokenCleanupInterval = setInterval(async () => {
    try {
      await passwordResetService.cleanupExpiredTokens();
    } catch (error) {
      console.error('Reset token cleanup job failed:', error);
    }
  }, 60 * 60 * 1000); // 1 hour

  console.log('🧹 Cleanup jobs started for expired verification codes and reset tokens');

  // Return cleanup function to stop intervals if needed
  return () => {
    clearInterval(verificationCleanupInterval);
    clearInterval(resetTokenCleanupInterval);
    console.log('🛑 Cleanup jobs stopped');
  };
};

/**
 * Run cleanup jobs once immediately (useful for server startup)
 */
const runImmediateCleanup = async () => {
  try {
    console.log('🧹 Running immediate cleanup of expired codes and tokens...');
    await Promise.all([
      verificationService.cleanupExpiredCodes(),
      passwordResetService.cleanupExpiredTokens()
    ]);
    console.log('✅ Immediate cleanup completed');
  } catch (error) {
    console.error('❌ Immediate cleanup failed:', error);
  }
};

module.exports = {
  startCleanupJobs,
  runImmediateCleanup
};