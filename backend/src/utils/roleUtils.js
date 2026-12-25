/**
 * Role-based access control utilities
 * Provides helper functions for checking user roles and permissions
 */

const User = require('../models/User');

/**
 * Available roles in the system
 */
const ROLES = {
  USER: 'user',
  ADMIN: 'admin'
};

/**
 * Check if a user has a specific role
 * @param {Object} user - User object
 * @param {string} role - Role to check
 * @returns {boolean} - True if user has the role
 */
const hasRole = (user, role) => {
  if (!user || !user.role) {
    return false;
  }
  return user.role === role;
};

/**
 * Check if a user has any of the specified roles
 * @param {Object} user - User object
 * @param {Array|string} roles - Role(s) to check
 * @returns {boolean} - True if user has any of the roles
 */
const hasAnyRole = (user, roles) => {
  if (!user || !user.role) {
    return false;
  }
  
  const roleArray = Array.isArray(roles) ? roles : [roles];
  return roleArray.includes(user.role);
};

/**
 * Check if a user is an admin
 * @param {Object} user - User object
 * @returns {boolean} - True if user is admin
 */
const isAdmin = (user) => {
  return hasRole(user, ROLES.ADMIN);
};

/**
 * Check if a user is a regular user
 * @param {Object} user - User object
 * @returns {boolean} - True if user is regular user
 */
const isUser = (user) => {
  return hasRole(user, ROLES.USER);
};

/**
 * Check if a user can access a resource (admin or owner)
 * @param {Object} user - User object
 * @param {string} resourceUserId - ID of the resource owner
 * @returns {boolean} - True if user can access the resource
 */
const canAccessResource = (user, resourceUserId) => {
  if (!user) {
    return false;
  }
  
  // Admin can access anything
  if (isAdmin(user)) {
    return true;
  }
  
  // User can access their own resources
  return user._id.toString() === resourceUserId.toString();
};

/**
 * Get user role from database by user ID
 * @param {string} userId - User ID
 * @returns {Promise<string|null>} - User role or null if not found
 */
const getUserRole = async (userId) => {
  try {
    const user = await User.findById(userId).select('role');
    return user ? user.role : null;
  } catch (error) {
    console.error('Error fetching user role:', error);
    return null;
  }
};

/**
 * Check if a user ID belongs to an admin
 * @param {string} userId - User ID
 * @returns {Promise<boolean>} - True if user is admin
 */
const isUserAdmin = async (userId) => {
  try {
    const user = await User.findById(userId).select('role');
    return user ? isAdmin(user) : false;
  } catch (error) {
    console.error('Error checking admin status:', error);
    return false;
  }
};

/**
 * Get all admin users
 * @returns {Promise<Array>} - Array of admin users
 */
const getAdminUsers = async () => {
  try {
    return await User.find({ role: ROLES.ADMIN }).select('-passwordHash');
  } catch (error) {
    console.error('Error fetching admin users:', error);
    return [];
  }
};

/**
 * Promote user to admin
 * @param {string} userId - User ID
 * @returns {Promise<Object|null>} - Updated user or null if failed
 */
const promoteToAdmin = async (userId) => {
  try {
    const user = await User.findByIdAndUpdate(
      userId,
      { role: ROLES.ADMIN },
      { new: true }
    ).select('-passwordHash');
    
    return user;
  } catch (error) {
    console.error('Error promoting user to admin:', error);
    return null;
  }
};

/**
 * Demote admin to regular user
 * @param {string} userId - User ID
 * @returns {Promise<Object|null>} - Updated user or null if failed
 */
const demoteToUser = async (userId) => {
  try {
    const user = await User.findByIdAndUpdate(
      userId,
      { role: ROLES.USER },
      { new: true }
    ).select('-passwordHash');
    
    return user;
  } catch (error) {
    console.error('Error demoting user:', error);
    return null;
  }
};

/**
 * Validate role value
 * @param {string} role - Role to validate
 * @returns {boolean} - True if role is valid
 */
const isValidRole = (role) => {
  return Object.values(ROLES).includes(role);
};

/**
 * Get role hierarchy level (higher number = more permissions)
 * @param {string} role - Role to check
 * @returns {number} - Role level
 */
const getRoleLevel = (role) => {
  const roleLevels = {
    [ROLES.USER]: 1,
    [ROLES.ADMIN]: 2
  };
  
  return roleLevels[role] || 0;
};

/**
 * Check if user has higher or equal role level than required
 * @param {Object} user - User object
 * @param {string} requiredRole - Required role
 * @returns {boolean} - True if user has sufficient role level
 */
const hasMinimumRole = (user, requiredRole) => {
  if (!user || !user.role) {
    return false;
  }
  
  const userLevel = getRoleLevel(user.role);
  const requiredLevel = getRoleLevel(requiredRole);
  
  return userLevel >= requiredLevel;
};

module.exports = {
  ROLES,
  hasRole,
  hasAnyRole,
  isAdmin,
  isUser,
  canAccessResource,
  getUserRole,
  isUserAdmin,
  getAdminUsers,
  promoteToAdmin,
  demoteToUser,
  isValidRole,
  getRoleLevel,
  hasMinimumRole
};