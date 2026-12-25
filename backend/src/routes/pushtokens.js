const express = require('express');
const router = express.Router();
const PushToken = require('../models/PushToken');
const { protect } = require('../middlewares/authMiddleware');

// Register or update push token
router.post('/', protect, async (req, res) => {
  const userId = req.user.id;
  const { token, platform, deviceId } = req.body;
  
  if (!token) return res.status(400).json({ error: 'token required' });

  try {
    // First, deactivate any existing tokens for this user/device combination
    if (deviceId) {
      await PushToken.updateMany(
        { userId, deviceId, token: { $ne: token } },
        { $set: { isActive: false } }
      );
    }

    const now = new Date();
    const updatePayload = {
      $set: {
        userId,
        token,
        platform: platform || 'unknown',
        deviceId: deviceId || '',
        isActive: true,
        lastUsed: now,
      },
      $setOnInsert: {
        createdAt: now,
      },
    };

    const options = { upsert: true, new: true, setDefaultsOnInsert: true };

    let pushToken = await PushToken.findOneAndUpdate({ token }, updatePayload, options);

    console.log(`✅ Push token registered for user ${userId}: ${token.substring(0, 20)}...`);
    
    res.json({ 
      success: true,
      message: 'Push token registered successfully',
      data: {
        id: pushToken._id,
        platform: pushToken.platform,
        isActive: pushToken.isActive
      }
    });
  } catch (err) {
    if (err?.code === 11000 && err?.keyPattern?.token) {
      // Another request inserted the same token concurrently. Update the existing document instead of failing.
      const pushToken = await PushToken.findOneAndUpdate(
        { token },
        {
          $set: {
            userId,
            platform: platform || 'unknown',
            deviceId: deviceId || '',
            isActive: true,
            lastUsed: new Date(),
          },
        },
        { new: true }
      );

      return res.json({
        success: true,
        message: 'Push token registered successfully',
        data: {
          id: pushToken?._id,
          platform: pushToken?.platform,
          isActive: pushToken?.isActive ?? true,
        },
      });
    }

    console.error('❌ Error registering push token:', err); 
    res.status(500).json({ 
      success: false,
      error: 'Failed to register push token',
      message: err.message
    }); 
  }
});

// Get user's push tokens
router.get('/', protect, async (req, res) => {
  const userId = req.user.id;

  try {
    const tokens = await PushToken.find({ userId, isActive: true })
      .select('token platform deviceId lastUsed createdAt')
      .sort({ lastUsed: -1 });

    res.json({
      success: true,
      count: tokens.length,
      data: tokens
    });
  } catch (err) {
    console.error('❌ Error fetching push tokens:', err);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch push tokens',
      message: err.message
    });
  }
});

// Delete a push token
router.delete('/:tokenId', protect, async (req, res) => {
  const userId = req.user.id;
  const { tokenId } = req.params;

  try {
    const result = await PushToken.findOneAndUpdate(
      { _id: tokenId, userId },
      { $set: { isActive: false } },
      { new: true }
    );

    if (!result) {
      return res.status(404).json({
        success: false,
        message: 'Push token not found'
      });
    }

    res.json({
      success: true,
      message: 'Push token deactivated successfully'
    });
  } catch (err) {
    console.error('❌ Error deleting push token:', err);
    res.status(500).json({
      success: false,
      error: 'Failed to delete push token',
      message: err.message
    });
  }
});

// Clean up invalid tokens (admin only)
router.post('/cleanup', protect, async (req, res) => {
  // This could be admin-only, but for now allow any authenticated user
  const { invalidTokens } = req.body;

  if (!invalidTokens || !Array.isArray(invalidTokens)) {
    return res.status(400).json({
      success: false,
      error: 'invalidTokens array required'
    });
  }

  try {
    const result = await PushToken.updateMany(
      { token: { $in: invalidTokens } },
      { $set: { isActive: false } }
    );

    console.log(`🧹 Cleaned up ${result.modifiedCount} invalid push tokens`);

    res.json({
      success: true,
      message: `Cleaned up ${result.modifiedCount} invalid tokens`,
      cleaned: result.modifiedCount
    });
  } catch (err) {
    console.error('❌ Error cleaning up tokens:', err);
    res.status(500).json({
      success: false,
      error: 'Failed to cleanup tokens',
      message: err.message
    });
  }
});

module.exports = router;
