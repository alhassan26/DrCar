const express = require('express');
const router = express.Router();
const Notification = require('../models/Notification');
const PushToken = require('../models/PushToken');
const { protect, protectUnverified, admin } = require('../middlewares/authMiddleware');
const mongoose = require('mongoose');
const fcmService = require('../services/fcmService');

const extractInvalidTokens = (errors = []) => {
  return errors
    .filter(({ error }) => typeof error === 'string' && (
      error.includes('UNREGISTERED') ||
      error.includes('NOT_FOUND') ||
      error.includes('INVALID_ARGUMENT') ||
      error.includes('UNREGISTERED_DEVICE') ||
      error.includes('INVALID_REGISTRATION') ||
      error.includes('NOT_FOUND')
    ))
    .map(({ token }) => token);
};

const isDevEnvironment = (process.env.NODE_ENV || '').toLowerCase() !== 'production';

const sendPushNotifications = async (pushTokens, notification, data = {}) => {
  if (!pushTokens || pushTokens.length === 0) {
    return { sent: 0, invalidTokens: [] };
  }

  try {
    const tokens = pushTokens.map(pt => pt.token);
    const result = await fcmService.sendMulticast(tokens, notification, data);
    const invalidTokens = extractInvalidTokens(result?.errors);

    if (isDevEnvironment) {
      console.log(`📨 FCM push result -> sent: ${result?.sent || 0}, errors: ${result?.errors?.length || 0}`);
    }

    return {
      sent: result?.sent || 0,
      invalidTokens,
      errors: result?.errors || []
    };
  } catch (error) {
    if (isDevEnvironment) {
      console.error('❌ Failed to send push notifications via FCM:', error);
    } else {
      console.error('❌ Failed to send push notifications via FCM');
    }
    return { sent: 0, invalidTokens: [], errors: [{ error: error?.message || 'UNKNOWN_ERROR' }] };
  }
};

// Get notifications for current user (allows unverified users)
router.get('/', protectUnverified, async (req, res) => {
  const userId = req.user.id;
  const { page = 1, limit = 100 } = req.query;
  
  try {
    const userObjectId = (() => { try { return new mongoose.Types.ObjectId(userId); } catch { return null; } })();

    // Build base visibility query
    // Show:
    //  - notifications owned by user
    //  - global notifications with no targeting
    //  - targeted notifications that include this user
    const visibilityOr = [
      { userId: userId },
      { isGlobal: true, targetUsers: { $exists: false } },
      { isGlobal: true, targetUsers: { $size: 0 } },
      { targetUsers: { $in: [userObjectId || userId] } },
      { isGlobal: true, targetUsers: { $in: [userObjectId || userId] } }
    ];

    // Exclude notifications the user has deleted (soft delete)
    // Handle both ObjectId and string-stored user values robustly
    const excludeDeleted = {
      $or: [
        { deletedBy: { $exists: false } },
        { deletedBy: { $size: 0 } },
        { deletedBy: { $not: { $elemMatch: { $or: [
          ...(userObjectId ? [{ user: userObjectId }] : []),
          { user: userId }
        ] } } } }
      ]
    };

    // Also exclude notifications explicitly hidden for this user (robust against legacy data)
    const excludeHidden = {
      $or: [
        { hiddenFor: { $exists: false } },
        { hiddenFor: { $size: 0 } },
        { hiddenFor: { $not: { $elemMatch: { $eq: String(userId) } } } }
      ]
    };

    const query = {
      $and: [
        { $or: visibilityOr },
        excludeDeleted,
        excludeHidden,
        { isActive: { $ne: false } }
      ]
    };

    const notifications = await Notification.find(query)
      .sort({ createdAt: -1 })
      .limit(parseInt(limit))
      .skip((parseInt(page) - 1) * parseInt(limit))
      .setOptions({ 
        readPreference: 'primary',
        readConcern: { level: 'majority' }
      });

    // Convert to consistent format (support both old and new structure)
    const formattedNotifications = notifications.map(notif => ({
      _id: notif._id,
      title: notif.title,
      message: notif.body || notif.message || '',
      body: notif.body || notif.message || '',
      type: notif.type || 'info',
      data: notif.data || {},
      navigationData: notif.navigationData,
      createdAt: notif.createdAt,
      read: notif.read || false,
      readBy: notif.readBy || [],
      deliveryStatus: notif.deliveryStatus || { push: false, realtime: false, inApp: true }
    }));

    // Prevent caching of notifications
    res.set('Cache-Control', 'no-store');
    res.json({
      success: true,
      data: formattedNotifications,
      count: formattedNotifications.length,
      page: parseInt(page),
      total: await Notification.countDocuments(query).setOptions({ 
        readPreference: 'primary',
        readConcern: { level: 'majority' }
      })
    });
  } catch (error) {
    console.error('❌ Error fetching notifications:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch notifications',
      message: error.message
    });
  }
});

// Admin or system endpoint: create + send a notification to one or many users
router.post('/send', protect, admin, async (req, res) => {
  const { userIds = [], title, body, data = {}, type = 'system' } = req.body;
  if (!title || !body) return res.status(400).json({ error: 'title + body required' });

  try {
    // Save notifications and send push & real-time
    const created = [];
    const pushTokens = [];

    for (const userId of userIds) {
      const notif = await Notification.create({ 
        userId, 
        title, 
        body, 
        data, 
        type,
        deliveryStatus: { push: false, realtime: false, inApp: true }
      });
      created.push(notif);

      // Get active push tokens for this user
      const tokens = await PushToken.find({ userId, isActive: true });
      if (isDevEnvironment) {
        console.log(`   Found ${tokens.length} active push tokens for user ${userId}`);
      }
      tokens.forEach(t => pushTokens.push({ userId, token: t.token }));

      // Send real-time via socket if online
      const io = req.app.get('io');
      const onlineUsers = req.app.get('onlineUsers');
      if (io && onlineUsers) {
        const sockets = onlineUsers.get(userId) || [];
        const notificationData = {
          _id: notif._id,
          title: notif.title,
          body: notif.body,
          message: notif.body, // Legacy compatibility
          type: notif.type,
          data: notif.data,
          navigationData: notif.navigationData,
          createdAt: notif.createdAt,
          read: notif.read,
          readBy: notif.readBy
        };
        sockets.forEach(socketId => {
          io.to(socketId).emit('notification', notificationData);
          console.log(`📡 Sent real-time notification to socket ${socketId} for user ${userId}`);
        });
        
        // Update delivery status
        if (sockets.length > 0) {
          await Notification.findByIdAndUpdate(notif._id, {
            'deliveryStatus.realtime': true
          });
        }
      }
    }

    // Send push notifications via FCM
    const notificationPayload = { title, body };
    const { sent: totalSent, invalidTokens = [], errors = [] } = await sendPushNotifications(
      pushTokens,
      notificationPayload,
      data
    );

    if (totalSent > 0) {
      await Notification.updateMany(
        { _id: { $in: created.map(n => n._id) } },
        { 'deliveryStatus.push': true }
      );
    }

    if (invalidTokens.length > 0) {
      await PushToken.updateMany(
        { token: { $in: invalidTokens } },
        { $set: { isActive: false } }
      );
      console.log(`🧹 Deactivated ${invalidTokens.length} invalid push tokens`);
    }

    res.json({ 
      success: true, 
      message: `Sent ${created.length} notifications`,
      data: {
        notifications: created.length,
        pushNotifications: totalSent,
        invalidTokens: invalidTokens.length,
        errors
      }
    });
  } catch (error) {
    console.error('❌ Error sending notifications:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to send notifications',
      message: error.message
    });
  }
});

// Legacy compatibility routes (allows unverified users)
router.post('/', protectUnverified, async (req, res) => {
  // Process notification creation request
  
  // Handle multiple request formats
  const { title, message, body, type, isGlobal, targetUsers, navigationData } = req.body;
  
  // Use body or message interchangeably
  const notificationBody = body || message;
  const notificationTitle = title;
  
  if (!notificationTitle || !notificationBody) {
    // Missing required fields
    return res.status(400).json({
      success: false,
      error: 'title and message/body are required',
      received: { title: notificationTitle, body: notificationBody }
    });
  }

  try {
    // Handle global notifications (broadcast to all users)
    if (isGlobal === true) {
      // Creating global notification
      
      // Get all active users for global notification
      const User = require('../models/User');
      const allUsers = await User.find({ isVerified: true }, '_id');
      const allUserIds = allUsers.map(user => user._id.toString());
      
      // Broadcasting to all users
      
      // Create notifications for all users
      const created = [];
      const pushTokens = [];

      for (const userId of allUserIds) {
        const notif = await Notification.create({ 
          userId, 
          title: notificationTitle, 
          body: notificationBody, 
          message: notificationBody, // Legacy compatibility
          type: type || 'info',
          data: { navigationData },
          navigationData,
          deliveryStatus: { push: false, realtime: false, inApp: true }
        });
        created.push(notif);

        // Get active push tokens for this user
        const tokens = await PushToken.find({ userId, isActive: true });
        if (isDevEnvironment) {
          console.log(`   Found ${tokens.length} active push tokens for user ${userId}`);
        }
        tokens.forEach(t => {
          pushTokens.push({ userId, token: t.token });
        });

        // Send real-time via socket if online
        const io = req.app.get('io');
        const onlineUsers = req.app.get('onlineUsers');
        if (io && onlineUsers) {
          const sockets = onlineUsers.get(userId) || [];
          const notificationData = {
            _id: notif._id,
            title: notif.title,
            body: notif.body,
            message: notif.body, // Legacy compatibility
            type: notif.type,
            data: notif.data,
            navigationData: notif.navigationData,
            createdAt: notif.createdAt,
            read: notif.read,
            readBy: notif.readBy
          };
          sockets.forEach(socketId => {
            io.to(socketId).emit('notification', notificationData);
            console.log(`📡 Sent real-time notification to socket ${socketId} for user ${userId}`);
          });
          
          // Update delivery status
          if (sockets.length > 0) {
            await Notification.findByIdAndUpdate(notif._id, {
              'deliveryStatus.realtime': true
            });
          }
        }
      }

      // Send push notifications via FCM
      const { sent: totalSent = 0, invalidTokens = [], errors = [] } = await sendPushNotifications(
        pushTokens,
        { title: notificationTitle, body: notificationBody },
        { navigationData }
      );

      if (totalSent > 0) {
        await Notification.updateMany(
          { _id: { $in: created.map(n => n._id) } },
          { 'deliveryStatus.push': true }
        );
      }

      if (invalidTokens.length > 0) {
        await PushToken.updateMany(
          { token: { $in: invalidTokens } },
          { $set: { isActive: false } }
        );
        console.log(`🧹 Deactivated ${invalidTokens.length} invalid push tokens`);
      }
      
      console.log(`✅ Created ${created.length} global notifications`);
      return res.status(201).json({
        success: true,
        message: `Created ${created.length} global notifications`,
        data: { 
          count: created.length, 
          notifications: created.slice(0, 5),
          pushNotifications: totalSent,
          invalidTokens: invalidTokens.length,
          errors
        } // Return first 5 for reference
      });
      
    } else if (targetUsers && targetUsers.length > 0) {
      // Creating targeted notifications
      
      // Send to specific users using the send endpoint logic
      const userIds = Array.isArray(targetUsers) ? targetUsers.map(id => id.toString()) : [targetUsers.toString()];
      
      const created = [];
      const pushTokens = [];

      for (const userId of userIds) {
        const notif = await Notification.create({ 
          userId, 
          title: notificationTitle, 
          body: notificationBody, 
          message: notificationBody, // Legacy compatibility
          type: type || 'info',
          data: { navigationData },
          navigationData,
          deliveryStatus: { push: false, realtime: false, inApp: true }
        });
        created.push(notif);

        const tokens = await PushToken.find({ userId, isActive: true });
        if (isDevEnvironment) {
          console.log(`   Found ${tokens.length} active push tokens for user ${userId}`);
        }
        tokens.forEach(t => {
          pushTokens.push({ userId, token: t.token });
        });

        const io = req.app.get('io');
        const onlineUsers = req.app.get('onlineUsers');
        if (io && onlineUsers) {
          const sockets = onlineUsers.get(userId) || [];
          const notificationData = {
            _id: notif._id,
            title: notif.title,
            body: notif.body,
            message: notif.body, // Legacy compatibility
            type: notif.type,
            data: notif.data,
            navigationData: notif.navigationData,
            createdAt: notif.createdAt,
            read: notif.read,
            readBy: notif.readBy
          };
          sockets.forEach(socketId => {
            io.to(socketId).emit('notification', notificationData);
            if (isDevEnvironment) {
              console.log(`📡 Sent real-time notification to socket ${socketId} for user ${userId}`);
            }
          });
          
          // Update delivery status
          if (sockets.length > 0) {
            await Notification.findByIdAndUpdate(notif._id, {
              'deliveryStatus.realtime': true
            });
          }
        }
      }

      const { sent: targetTotalSent = 0, invalidTokens: targetInvalidTokens = [], errors = [] } = await sendPushNotifications(
        pushTokens,
        { title: notificationTitle, body: notificationBody },
        { navigationData }
      );

      if (targetTotalSent > 0) {
        await Notification.updateMany(
          { _id: { $in: created.map(n => n._id) } },
          { 'deliveryStatus.push': true }
        );
      }

      if (targetInvalidTokens.length > 0) {
        await PushToken.updateMany(
          { token: { $in: targetInvalidTokens } },
          { $set: { isActive: false } }
        );
        console.log(`🧹 Deactivated ${targetInvalidTokens.length} invalid push tokens`);
      }
      
      console.log(`✅ Created ${created.length} targeted notifications`);
      return res.status(201).json({
        success: true,
        message: `Created ${created.length} targeted notifications`,
        data: { 
          count: created.length, 
          notifications: created,
          pushNotifications: targetTotalSent,
          invalidTokens: targetInvalidTokens.length,
          errors
        }
      });
    } else {
      // Handle case where isGlobal is false and targetUsers is empty - send to current user only
      // Creating notification for current user
      
      const currentUserId = req.user.id;
      
      // Create notification for current user
      const notif = await Notification.create({ 
        userId: currentUserId, 
        title: notificationTitle, 
        body: notificationBody, 
        message: notificationBody, // Legacy compatibility
        type: type || 'info',
        data: { navigationData },
        navigationData,
        deliveryStatus: { push: false, realtime: false, inApp: true }
      });

      // Get active push tokens for current user
      const tokens = await PushToken.find({ userId: currentUserId, isActive: true });
      if (isDevEnvironment) {
        console.log(`   Found ${tokens.length} active push tokens for current user ${currentUserId}`);
      }
      const pushTokens = tokens.map(t => ({ userId: currentUserId, token: t.token }));

      // Send real-time via socket if online
      const io = req.app.get('io');
      const onlineUsers = req.app.get('onlineUsers');
      if (io && onlineUsers) {
        const sockets = onlineUsers.get(currentUserId) || [];
        const notificationData = {
          _id: notif._id,
          title: notif.title,
          body: notif.body,
          message: notif.body, // Legacy compatibility
          type: notif.type,
          data: notif.data,
          navigationData: notif.navigationData,
          createdAt: notif.createdAt,
          read: notif.read,
          readBy: notif.readBy
        };
        sockets.forEach(socketId => {
          io.to(socketId).emit('notification', notificationData);
          console.log(`📡 Sent real-time notification to socket ${socketId} for current user ${currentUserId}`);
        });
        
        // Update delivery status
        await Notification.findByIdAndUpdate(notif._id, {
          'deliveryStatus.realtime': true
        });
      }

      const { sent: selfSent = 0, invalidTokens: selfInvalidTokens = [], errors = [] } = await sendPushNotifications(
        pushTokens,
        { title: notificationTitle, body: notificationBody },
        { navigationData }
      );

      if (selfSent > 0) {
        await Notification.findByIdAndUpdate(notif._id, {
          'deliveryStatus.push': true
        });
      }

      if (selfInvalidTokens.length > 0) {
        await PushToken.updateMany(
          { token: { $in: selfInvalidTokens } },
          { $set: { isActive: false } }
        );
        console.log(`🧹 Deactivated ${selfInvalidTokens.length} invalid push tokens`);
      }

      console.log(`✅ Created notification for current user`);
      return res.status(201).json({
        success: true,
        message: 'Created notification for current user',
        data: { 
          count: 1, 
          notifications: [notif],
          pushNotifications: selfSent,
          invalidTokens: selfInvalidTokens.length,
          errors
        }
      });
    }
  } catch (error) {
    console.error('❌ Error creating notification:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to create notification',
      message: error.message
    });
  }
});

// Mark notification as read (allows unverified users)
router.put('/:id/read', protectUnverified, async (req, res) => {
  const userId = req.user.id;
  const notificationId = req.params.id;
  
  try {
    const notification = await Notification.findById(notificationId);
    
    if (!notification) {
      return res.status(404).json({
        success: false,
        message: 'Notification not found'
      });
    }

    // Check if user has access to this notification
    const userObjectId = (() => { try { return new mongoose.Types.ObjectId(userId); } catch { return null; } })();
    const isTargeted = Array.isArray(notification.targetUsers) && notification.targetUsers.some(u => String(u) === String(userId));
    if (String(notification.userId) !== String(userId) && 
        !notification.isGlobal && 
        !isTargeted) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }

    // Update read status (support both new and legacy format)
    const updateData = { read: true };
    
    // Also update legacy readBy array
    const alreadyRead = notification.readBy.find(
      read => read.user.toString() === userId
    );
    
    if (!alreadyRead) {
      updateData.$push = {
        readBy: {
          user: userId,
          readAt: new Date()
        }
      };
    }
    
    await Notification.findByIdAndUpdate(notificationId, updateData);

    res.json({
      success: true,
      message: 'Notification marked as read'
    });
  } catch (error) {
    console.error('❌ Error marking notification as read:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to mark notification as read',
      message: error.message
    });
  }
});

// Delete all notifications for current user - MUST be before /:id route (allows unverified users)
router.delete('/all', protectUnverified, async (req, res) => {
  const userId = req.user.id;
  
  try {
    const userObjectId = (() => { try { return new mongoose.Types.ObjectId(userId); } catch { return null; } })();

    // Build visibility query for all notifications visible to this user
    const visibilityOr = [
      { userId: userId },
      { isGlobal: true, targetUsers: { $in: [userObjectId || userId] } },
      { isGlobal: true, targetUsers: { $exists: false } },
      { isGlobal: true, targetUsers: { $size: 0 } }
    ];

    // Only update docs not already marked deleted by this user
    const filter = userObjectId ? { 'deletedBy.user': { $ne: userObjectId } } : {};

    const updateQuery = { $and: [ { $or: visibilityOr }, filter ] };

    const update = { 
      $push: { deletedBy: { user: userObjectId || userId, deletedAt: new Date() } },
      $addToSet: { hiddenFor: String(userId) }
    };

    const updateResult = await Notification.updateMany(updateQuery, update, {
      writeConcern: { w: 'majority', j: true }
    });

    // Prevent caching of notifications
    res.set('Cache-Control', 'no-store');
    res.json({
      success: true,
      message: `Marked ${updateResult.modifiedCount || updateResult.nModified || 0} notifications as deleted for this user`,
      data: {
        matchedCount: updateResult.matchedCount ?? updateResult.nMatched ?? 0,
        modifiedCount: updateResult.modifiedCount ?? updateResult.nModified ?? 0,
      }
    });
  } catch (error) {
    console.error('❌ Error deleting all notifications:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to delete all notifications',
      message: error.message
    });
  }
});

// Delete notification (allows unverified users)
router.delete('/:id', protectUnverified, async (req, res) => {
  const userId = req.user.id;
  const notificationId = req.params.id;
  
  try {
    console.log(`🗑️ Attempting to delete notification ${notificationId} for user ${userId}`);

    const userObjectId = (() => { try { return new mongoose.Types.ObjectId(userId); } catch { return null; } })();
    const notification = await Notification.findById(notificationId).setOptions({ readPreference: 'primary' });
    
    if (!notification) {
      console.log(`❌ Notification ${notificationId} not found`);
      return res.status(404).json({
        success: false,
        message: 'Notification not found'
      });
    }

    // Check if user has access to this notification
    const notificationUserId = notification.userId ? String(notification.userId) : null;
    const requestUserId = String(userId);
    const isTargeted = Array.isArray(notification.targetUsers) && notification.targetUsers.some(u => String(u) === requestUserId);
    const hasAccess = (notificationUserId === requestUserId) || notification.isGlobal === true || isTargeted;
    
    if (!hasAccess) {
      console.log(`❌ Access denied for user ${requestUserId} to notification ${notificationId}`);
      return res.status(403).json({ success: false, message: 'Access denied' });
    }

    // Soft-delete for this user by marking deletedBy
    if (userObjectId) {
      await Notification.updateOne(
        { _id: notificationId, 'deletedBy.user': { $ne: userObjectId } },
        { 
          $push: { deletedBy: { user: userObjectId, deletedAt: new Date() } },
          $addToSet: { hiddenFor: String(userId) }
        },
        { writeConcern: { w: 'majority', j: true } }
      );
    } else {
      // If userObjectId couldn't be constructed, still hide via hiddenFor
      await Notification.updateOne(
        { _id: notificationId },
        { $addToSet: { hiddenFor: String(userId) } },
        { writeConcern: { w: 'majority', j: true } }
      );
    }

    // Prevent caching and respond success
    res.set('Cache-Control', 'no-store');
    res.json({
      success: true,
      message: 'Notification deleted for user',
      deletedId: notificationId
    });
  } catch (error) {
    console.error('❌ Error deleting notification:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to delete notification',
      message: error.message
    });
  }
});

// Mark all notifications as read for current user (allows unverified users)
router.put('/mark-all-read', protectUnverified, async (req, res) => {
  const userId = req.user.id;
  
  try {
    const userObjectId = (() => { try { return new mongoose.Types.ObjectId(userId); } catch { return null; } })();
    // Build query for user's notifications
    const query = {
      $or: [
        { userId: userId },
        { isGlobal: true, targetUsers: { $in: [userObjectId || userId] } },
        { isGlobal: true, targetUsers: { $exists: false } }
      ]
    };

    // Update all user notifications to read
    const updateResult = await Notification.updateMany(
      query,
      {
        $set: { read: true },
        $addToSet: {
          readBy: {
            user: userObjectId || userId,
            readAt: new Date()
          }
        }
      }
    );

    console.log(`✅ Marked ${updateResult.matchedCount} notifications as read for user ${userId}`);

    res.json({
      success: true,
      message: `Marked ${updateResult.matchedCount} notifications as read`,
      data: {
        matchedCount: updateResult.matchedCount,
        modifiedCount: updateResult.modifiedCount
      }
    });
  } catch (error) {
    console.error('❌ Error marking all notifications as read:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to mark all notifications as read',
      message: error.message
    });
  }
});

// Admin maintenance: hide legacy notifications for a user
router.post('/maintenance/hide-legacy', protect, admin, async (req, res) => {
  try {
    const { userId, notificationIds = [], createdBefore } = req.body || {};
    if (!userId) {
      return res.status(400).json({ success: false, message: 'userId is required' });
    }

    const userObjectId = (() => { try { return new mongoose.Types.ObjectId(userId); } catch { return null; } })();

    const conditions = [];
    if (Array.isArray(notificationIds) && notificationIds.length > 0) {
      const ids = notificationIds
        .map(id => { try { return new mongoose.Types.ObjectId(id); } catch { return null; } })
        .filter(Boolean);
      if (ids.length > 0) {
        conditions.push({ _id: { $in: ids } });
      }
    }

    if (createdBefore) {
      const dt = new Date(createdBefore);
      if (!isNaN(dt.getTime())) {
        conditions.push({ createdAt: { $lt: dt } });
      }
    }

    if (conditions.length === 0) {
      return res.status(400).json({ success: false, message: 'Provide notificationIds or createdBefore' });
    }

    // Limit to notifications visible to this user
    const visibilityOr = [
      { userId: userId },
      { isGlobal: true, targetUsers: { $exists: false } },
      { isGlobal: true, targetUsers: { $size: 0 } },
      { targetUsers: { $in: [userObjectId || userId] } },
      { isGlobal: true, targetUsers: { $in: [userObjectId || userId] } }
    ];

    const query = {
      $and: [
        { $or: visibilityOr },
        { $or: conditions }
      ]
    };

    const update = {
      $addToSet: { hiddenFor: String(userId) }
    };

    if (userObjectId) {
      update.$push = { deletedBy: { user: userObjectId, deletedAt: new Date() } };
    }

    const result = await Notification.updateMany(query, update, { writeConcern: { w: 'majority', j: true } });

    return res.json({
      success: true,
      message: 'Legacy notifications hidden for user',
      data: { matchedCount: result.matchedCount ?? result.n, modifiedCount: result.modifiedCount ?? result.nModified }
    });
  } catch (error) {
    console.error('❌ Error hiding legacy notifications:', error);
    return res.status(500).json({ success: false, message: 'Failed to hide legacy notifications', error: error.message });
  }
});

// Admin maintenance: deactivate legacy notifications globally (for ALL users)
router.post('/maintenance/deactivate-legacy-global', protect, admin, async (req, res) => {
  try {
    const { notificationIds = [], createdBefore } = req.body || {};

    const conditions = [];
    if (Array.isArray(notificationIds) && notificationIds.length > 0) {
      const ids = notificationIds
        .map(id => { try { return new mongoose.Types.ObjectId(id); } catch { return null; } })
        .filter(Boolean);
      if (ids.length > 0) {
        conditions.push({ _id: { $in: ids } });
      }
    }

    if (createdBefore) {
      const dt = new Date(createdBefore);
      if (!isNaN(dt.getTime())) {
        conditions.push({ createdAt: { $lt: dt } });
      }
    }

    if (conditions.length === 0) {
      return res.status(400).json({ success: false, message: 'Provide notificationIds or createdBefore' });
    }

    const query = {
      $and: [
        { $or: conditions },
        { isActive: { $ne: false } }
      ]
    };

    const result = await Notification.updateMany(query, { $set: { isActive: false } }, { writeConcern: { w: 'majority', j: true } });

    return res.json({
      success: true,
      message: 'Legacy notifications deactivated globally',
      data: { matchedCount: result.matchedCount ?? result.n, modifiedCount: result.modifiedCount ?? result.nModified }
    });
  } catch (error) {
    console.error('❌ Error deactivating legacy notifications globally:', error);
    return res.status(500).json({ success: false, message: 'Failed to deactivate legacy notifications', error: error.message });
  }
});

module.exports = router;
