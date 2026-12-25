const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema({
  userId: { 
    type: String, 
    required: true,
    index: true // Add index for faster user queries
  },
  title: {
    type: String,
    required: [true, 'Notification title is required'],
    trim: true,
    maxlength: [100, 'Title cannot exceed 100 characters']
  },
  body: {
    type: String,
    required: [true, 'Notification body is required'],
    trim: true,
    maxlength: [500, 'Body cannot exceed 500 characters']
  },
  data: {
    type: Object,
    default: {}
  },
  type: {
    type: String,
    enum: ['system', 'car', 'brand', 'category', 'general', 'info', 'success', 'warning', 'error'],
    default: 'system'
  },
  read: { 
    type: Boolean, 
    default: false 
  },
  // Legacy fields for backward compatibility
  message: {
    type: String,
    trim: true,
    maxlength: [500, 'Message cannot exceed 500 characters']
  },
  isGlobal: {
    type: Boolean,
    default: false
  },
  targetUsers: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  navigationData: {
    type: {
      type: String,
      enum: ['car', 'brand', 'category', 'general', 'none'],
      default: 'none'
    },
    id: {
      type: String,
      default: ''
    },
    name: {
      type: String,
      default: ''
    }
  },
  readBy: [{
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    readAt: {
      type: Date,
      default: Date.now
    }
  }],
  deletedBy: [{
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    deletedAt: {
      type: Date,
      default: Date.now
    }
  }],
  // New robust per-user hide marker to handle legacy/migration issues
  hiddenFor: {
    type: [String],
    default: []
  },
  isActive: {
    type: Boolean,
    default: true
  },
  deliveryStatus: {
    push: { type: Boolean, default: false },
    realtime: { type: Boolean, default: false },
    inApp: { type: Boolean, default: true }
  }
}, {
  timestamps: true
});

// Add indexes for better performance
notificationSchema.index({ userId: 1, createdAt: -1 });
notificationSchema.index({ createdAt: -1 });
notificationSchema.index({ type: 1 });
notificationSchema.index({ 'deletedBy.user': 1 });
notificationSchema.index({ hiddenFor: 1 });

module.exports = mongoose.model('Notification', notificationSchema);
