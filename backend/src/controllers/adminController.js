const User = require('../models/User');
const Car = require('../models/Car');
const Category = require('../models/Category');
const Brand = require('../models/Brand');
const Notification = require('../models/Notification');
const { ROLES, isValidRole, promoteToAdmin, demoteToUser } = require('../utils/roleUtils');

// @desc    Get admin dashboard statistics
// @route   GET /api/admin/stats
// @access  Private/Admin
const getAdminStats = async (req, res, next) => {
  try {
    // Get counts from database
    const [totalCars, totalUsers, totalCategories, totalBrands] = await Promise.all([
      Car.countDocuments(),
      User.countDocuments(),
      Category.countDocuments(),
      Brand.countDocuments()
    ]);

    res.json({
      success: true,
      data: {
        totalCars,
        totalUsers,
        totalCategories,
        totalBrands
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get all users for admin
// @route   GET /api/admin/users
// @access  Private/Admin
const getUsers = async (req, res, next) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const users = await User.find()
      .select('-passwordHash')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    const total = await User.countDocuments();

    res.json({
      success: true,
      data: users,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Create notification for all users
// @route   POST /api/admin/notifications/broadcast
// @access  Private/Admin
const broadcastNotification = async (req, res, next) => {
  try {
    const { title, message, type = 'general' } = req.body;

    if (!title || !message) {
      return res.status(400).json({
        success: false,
        message: 'Title and message are required'
      });
    }

    // Get all user IDs
    const users = await User.find({}, '_id');
    const userIds = users.map(user => user._id);

    // Create notification
    const notification = await Notification.create({
      title,
      message,
      type,
      targetUsers: userIds,
      createdBy: req.user.id
    });

    res.status(201).json({
      success: true,
      message: 'Notification sent to all users',
      data: notification
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update user role
// @route   PUT /api/admin/users/:id/role
// @access  Private/Admin
const updateUserRole = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { role } = req.body;

    // Validate role
    if (!isValidRole(role)) {
      return res.status(400).json({
        success: false,
        message: `Invalid role. Must be one of: ${Object.values(ROLES).join(', ')}`
      });
    }

    // Prevent admin from demoting themselves
    if (id === req.user.id && role !== 'admin') {
      return res.status(400).json({
        success: false,
        message: 'Cannot change your own admin role'
      });
    }

    // Find and update user
    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Update role
    user.role = role;
    await user.save();

    res.json({
      success: true,
      message: `User role updated to ${role}`,
      data: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get user by ID with role information
// @route   GET /api/admin/users/:id
// @access  Private/Admin
const getUserById = async (req, res, next) => {
  try {
    const { id } = req.params;

    const user = await User.findById(id).select('-passwordHash');
    
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    res.json({
      success: true,
      data: {
        ...user.toObject(),
        isAdmin: user.isAdmin(),
        isUser: user.isUser()
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get all admin users
// @route   GET /api/admin/users/admins
// @access  Private/Admin
const getAdminUsers = async (req, res, next) => {
  try {
    const adminUsers = await User.find({ role: 'admin' }).select('-passwordHash');

    res.json({
      success: true,
      data: adminUsers,
      count: adminUsers.length
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getAdminStats,
  getUsers,
  broadcastNotification,
  updateUserRole,
  getUserById,
  getAdminUsers
};
