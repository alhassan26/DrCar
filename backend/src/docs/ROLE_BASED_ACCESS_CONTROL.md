# Role-Based Access Control (RBAC) System

## Overview

The enhanced role-based access control system provides comprehensive user role management and permission checking throughout the application.

## Available Roles

- **user**: Regular application users with standard permissions
- **admin**: Administrative users with elevated permissions

## Middleware Functions

### Authentication Middleware (`authMiddleware.js`)

#### `protect`
- Verifies JWT token and loads user data
- Required for all protected routes

#### `admin`
- Requires admin role
- Must be used after `protect` middleware

#### `requireRole(roles)`
- Flexible role checking middleware
- Accepts single role or array of roles
- Usage: `requireRole('admin')` or `requireRole(['admin', 'user'])`

#### `adminOrOwner(userIdField)`
- Allows access if user is admin OR owns the resource
- Configurable field name for user ID (default: 'userId')
- Usage: `adminOrOwner('userId')` or `adminOrOwner('createdBy')`

## Role Utilities (`roleUtils.js`)

### Role Constants
```javascript
const { ROLES } = require('../utils/roleUtils');
// ROLES.USER = 'user'
// ROLES.ADMIN = 'admin'
```

### User Role Checking
```javascript
const { isAdmin, isUser, hasRole, hasAnyRole } = require('../utils/roleUtils');

// Check specific roles
isAdmin(user)           // Returns true if user is admin
isUser(user)            // Returns true if user is regular user
hasRole(user, 'admin')  // Check for specific role
hasAnyRole(user, ['admin', 'user']) // Check for any of multiple roles
```

### Resource Access Control
```javascript
const { canAccessResource } = require('../utils/roleUtils');

// Check if user can access a resource (admin or owner)
canAccessResource(user, resourceUserId)
```

### Database Operations
```javascript
const { getUserRole, isUserAdmin, getAdminUsers, promoteToAdmin, demoteToUser } = require('../utils/roleUtils');

// Async database operations
const role = await getUserRole(userId);
const isAdmin = await isUserAdmin(userId);
const admins = await getAdminUsers();
const updatedUser = await promoteToAdmin(userId);
const updatedUser = await demoteToUser(userId);
```

### Role Validation
```javascript
const { isValidRole, getRoleLevel, hasMinimumRole } = require('../utils/roleUtils');

isValidRole('admin')                    // Validate role string
getRoleLevel('admin')                   // Get numeric role level
hasMinimumRole(user, 'admin')          // Check minimum role requirement
```

## User Model Methods

The User model includes instance methods for role checking:

```javascript
const user = await User.findById(userId);

user.isAdmin()                          // Check if user is admin
user.isUser()                           // Check if user is regular user
user.hasRole('admin')                   // Check for specific role
user.canAccessResource(resourceUserId)  // Check resource access
```

## Admin API Endpoints

### User Management
- `GET /api/admin/users` - Get all users (paginated)
- `GET /api/admin/users/admins` - Get all admin users
- `GET /api/admin/users/:id` - Get specific user with role info
- `PUT /api/admin/users/:id/role` - Update user role

### Statistics
- `GET /api/admin/stats` - Get admin dashboard statistics

### Notifications
- `POST /api/admin/notifications/broadcast` - Send notification to all users

## Usage Examples

### Protecting Routes with Different Role Requirements

```javascript
const { protect, admin, requireRole, adminOrOwner } = require('../middlewares/authMiddleware');

// Admin only
router.get('/admin-only', protect, admin, controller);

// Specific role
router.get('/admin-or-moderator', protect, requireRole(['admin', 'moderator']), controller);

// Admin or resource owner
router.get('/users/:userId/profile', protect, adminOrOwner('userId'), controller);
```

### Controller Role Checking

```javascript
const { isAdmin, canAccessResource } = require('../utils/roleUtils');

const someController = async (req, res) => {
  // Check if current user is admin
  if (isAdmin(req.user)) {
    // Admin-specific logic
  }
  
  // Check if user can access specific resource
  if (canAccessResource(req.user, resourceUserId)) {
    // Allow access
  } else {
    return res.status(403).json({ message: 'Access denied' });
  }
};
```

### Role Management

```javascript
const { promoteToAdmin, demoteToUser, isValidRole } = require('../utils/roleUtils');

// Promote user to admin
const updateUserRole = async (req, res) => {
  const { userId } = req.params;
  const { role } = req.body;
  
  if (!isValidRole(role)) {
    return res.status(400).json({ message: 'Invalid role' });
  }
  
  const updatedUser = role === 'admin' 
    ? await promoteToAdmin(userId)
    : await demoteToUser(userId);
    
  res.json({ user: updatedUser });
};
```

## Security Considerations

1. **Self-Protection**: Admins cannot demote themselves
2. **Role Validation**: All role changes are validated against allowed roles
3. **Resource Ownership**: Users can only access their own resources unless they're admin
4. **Token Verification**: All protected routes verify JWT tokens
5. **Database Consistency**: Role changes are atomic and validated

## Testing Endpoints

For development and testing purposes:

- `GET /api/auth/role-test` - Test role utilities with current user
- `GET /api/auth/admin-only-test` - Test admin-only access

## Migration Notes

The User model already includes the `role` field with proper enum validation. No database migration is required for existing users as they will default to 'user' role.