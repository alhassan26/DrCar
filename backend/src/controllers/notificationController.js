const Notification = require('../models/Notification');
const User = require('../models/User');
const { body, validationResult } = require('express-validator');
const { Expo } = require('expo-server-sdk');

// @desc    Get all notifications for user
// @route   GET /api/notifications
// @access  Private
const getNotifications = async (req, res, next) => {
  try {
    const { page = 1, limit = 10 } = req.query;
    
    const query = {
      $or: [
        { isGlobal: true },
        { targetUsers: req.user.id }
      ],
      isActive: true
    };

    const notifications = await Notification.find(query)
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .sort({ createdAt: -1 });

    const total = await Notification.countDocuments(query);

    res.json({
      success: true,
      count: notifications.length,
      total,
      page: parseInt(page),
      pages: Math.ceil(total / limit),
      data: notifications
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get single notification
// @route   GET /api/notifications/:id
// @access  Private
const getNotification = async (req, res, next) => {
  try {
    const notification = await Notification.findById(req.params.id);

    if (!notification) {
      return res.status(404).json({
        success: false,
        message: 'Notification not found'
      });
    }

    // Check if user has access to this notification
    if (!notification.isGlobal && !notification.targetUsers.includes(req.user.id)) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }

    res.json({
      success: true,
      data: notification
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Create notification
// @route   POST /api/notifications
// @access  Private/Admin
const createNotification = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const notification = await Notification.create(req.body);

    // Send push notifications
    await sendPushNotifications(notification);

    res.status(201).json({
      success: true,
      message: 'Notification created successfully',
      data: notification
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update notification
// @route   PUT /api/notifications/:id
// @access  Private/Admin
const updateNotification = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const notification = await Notification.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true
    });

    if (!notification) {
      return res.status(404).json({
        success: false,
        message: 'Notification not found'
      });
    }

    res.json({
      success: true,
      message: 'Notification updated successfully',
      data: notification
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete notification
// @route   DELETE /api/notifications/:id
// @access  Private/Admin
const deleteNotification = async (req, res, next) => {
  try {
    const { id } = req.params;
    
    // Check if the ID is a valid MongoDB ObjectId
    const mongoose = require('mongoose');
    
    if (!mongoose.Types.ObjectId.isValid(id)) {
      // Invalid ObjectId (likely client-generated ID) - return success without doing anything
      // The client will handle local deletion
      console.log(`Skipping deletion of client-generated notification ID: ${id}`);
      return res.status(200).json({
        success: true,
        message: 'Client-generated notification handled locally',
        data: { _id: id }
      });
    }
    
    // Valid ObjectId - proceed with deletion
    const notification = await Notification.findByIdAndDelete(id);

    if (!notification) {
      console.log(`Notification not found: ${id}`);
      return res.status(404).json({
        success: false,
        message: 'Notification not found'
      });
    }

    res.json({
      success: true,
      message: 'Notification deleted successfully'
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Mark notification as read
// @route   PUT /api/notifications/:id/read
// @access  Private
const markAsRead = async (req, res, next) => {
  try {
    const notification = await Notification.findById(req.params.id);

    if (!notification) {
      return res.status(404).json({
        success: false,
        message: 'Notification not found'
      });
    }

    // Check if already read by user
    const alreadyRead = notification.readBy.find(
      read => read.user.toString() === req.user.id
    );

    if (!alreadyRead) {
      notification.readBy.push({
        user: req.user.id,
        readAt: new Date()
      });
      await notification.save();
    }

    res.json({
      success: true,
      message: 'Notification marked as read'
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Mark all notifications as read for user
// @route   PUT /api/notifications/mark-all-read
// @access  Private
const markAllAsRead = async (req, res, next) => {
  try {
    const query = {
      $or: [
        { isGlobal: true },
        { targetUsers: req.user.id }
      ],
      isActive: true
    };

    const notifications = await Notification.find(query);

    for (const notification of notifications) {
      const alreadyRead = notification.readBy.find(
        read => read.user.toString() === req.user.id
      );

      if (!alreadyRead) {
        notification.readBy.push({
          user: req.user.id,
          readAt: new Date()
        });
        await notification.save();
      }
    }

    res.json({
      success: true,
      message: 'All notifications marked as read'
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete all notifications for user
// @route   DELETE /api/notifications/all
// @access  Private
const deleteAllNotifications = async (req, res, next) => {
  try {
    const query = {
      $or: [
        { isGlobal: true },
        { targetUsers: req.user.id }
      ],
      isActive: true
    };

    await Notification.updateMany(query, { isActive: false });

    res.json({
      success: true,
      message: 'All notifications deleted successfully'
    });
  } catch (error) {
    next(error);
  }
};

// Helper function to send push notifications
const sendPushNotifications = async (notification) => {
  try {
    const expo = new Expo();
    let users = [];

    if (notification.isGlobal) {
      // Get all users with push tokens
      users = await User.find({ 
        pushToken: { $exists: true, $ne: null },
        isVerified: true 
      });
    } else if (notification.targetUsers && notification.targetUsers.length > 0) {
      // Get specific target users with push tokens
      users = await User.find({ 
        _id: { $in: notification.targetUsers },
        pushToken: { $exists: true, $ne: null },
        isVerified: true 
      });
    }

    if (users.length === 0) {
      console.log('No users with push tokens found');
      return;
    }

    // Create messages array
    const messages = [];
    for (const user of users) {
      if (!Expo.isExpoPushToken(user.pushToken)) {
        console.error(`Push token ${user.pushToken} is not a valid Expo push token`);
        continue;
      }

      messages.push({
        to: user.pushToken,
        sound: 'default',
        title: notification.title,
        body: notification.message,
        data: {
          notificationId: notification._id.toString(),
          type: notification.navigationData?.type || 'none',
          targetId: notification.navigationData?.id || '',
          targetName: notification.navigationData?.name || ''
        },
      });
    }

    if (messages.length === 0) {
      console.log('No valid push tokens found');
      return;
    }

    // Send notifications in chunks
    const chunks = expo.chunkPushNotifications(messages);
    const tickets = [];

    for (const chunk of chunks) {
      try {
        const ticketChunk = await expo.sendPushNotificationsAsync(chunk);
        tickets.push(...ticketChunk);
      } catch (error) {
        console.error('Error sending push notification chunk:', error);
      }
    }

    console.log(`Sent ${tickets.length} push notifications`);
  } catch (error) {
    console.error('Error in sendPushNotifications:', error);
  }
};

// Validation rules
const notificationValidation = [
  body('title').trim().isLength({ min: 2, max: 100 }).withMessage('Title must be between 2-100 characters'),
  body('message').trim().isLength({ min: 2, max: 500 }).withMessage('Message must be between 2-500 characters'),
  body('type').optional().isIn(['info', 'success', 'warning', 'error']).withMessage('Invalid notification type')
];

module.exports = {
  getNotifications,
  getNotification,
  createNotification,
  updateNotification,
  deleteNotification,
  markAsRead,
  markAllAsRead,
  deleteAllNotifications,
  notificationValidation
};
