const mongoose = require('mongoose');

const PushTokenSchema = new mongoose.Schema({
  userId: { 
    type: String, 
    required: true,
    index: true // Add index for faster queries
  },
  token: { 
    type: String, 
    required: true,
    unique: true // Ensure tokens are unique
  },
  platform: {
    type: String,
    enum: ['ios', 'android', 'web'],
    default: 'unknown'
  },
  deviceId: {
    type: String,
    default: ''
  },
  isActive: {
    type: Boolean,
    default: true
  },
  lastUsed: {
    type: Date,
    default: Date.now
  },
  createdAt: { 
    type: Date, 
    default: Date.now 
  }
});

// Create compound index for efficient user token lookups
PushTokenSchema.index({ userId: 1, isActive: 1 });

// Automatic cleanup of inactive tokens (older than 90 days)
PushTokenSchema.index({ lastUsed: 1 }, { expireAfterSeconds: 7776000 }); // 90 days

module.exports = mongoose.model('PushToken', PushTokenSchema);
