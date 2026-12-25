const mongoose = require('mongoose');

const refreshTokenSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  },
  tokenHash: {
    type: String,
    required: true,
    index: true,
    unique: true,
  },
  expiresAt: {
    type: Date,
    required: true,
    index: true,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
  createdByIp: {
    type: String,
  },
  revokedAt: {
    type: Date,
  },
  replacedByTokenHash: {
    type: String,
  },
}, {
  timestamps: false,
});

refreshTokenSchema.index({ user: 1, expiresAt: -1 });

module.exports = mongoose.model('RefreshToken', refreshTokenSchema);
