const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Name is required'],
    trim: true,
    maxlength: [50, 'Name cannot exceed 50 characters']
  },
  email: {
    type: String,
    required: [true, 'Email is required'],
    unique: true,
    lowercase: true,
    match: [/^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/, 'Please enter a valid email']
  },
  passwordHash: {
    type: String,
    required: function() { 
      return this.authProvider === 'local'; 
    },
    minlength: [6, 'Password must be at least 6 characters']
  },
  role: {
    type: String,
    enum: ['user', 'admin'],
    default: 'user'
  },
  isVerified: {
    type: Boolean,
    default: false
  },
  verificationCode: {
    type: String
  },
  verificationCodeExpires: {
    type: Date
  },
  googleId: {
    type: String,
    sparse: true // Allows multiple null values but ensures uniqueness when not null
  },
  authProvider: {
    type: String,
    enum: ['local', 'google'],
    default: 'local'
  },
  resetPasswordToken: {
    type: String
  },
  resetPasswordExpire: {
    type: Date
  },
  pushToken: {
    type: String,
    default: null
  },
  profilePicture: {
    type: String,
    default: null
  },
  lastLoginAt: {
    type: Date,
    default: null
  },
  lastPasswordChange: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

// Hash password before saving (only for local auth)
userSchema.pre('save', async function(next) {
  if (!this.isModified('passwordHash') || this.authProvider !== 'local') {
    return next();
  }
  
  if (this.passwordHash) {
    // Update last password change timestamp if password was modified
    if (this.isModified('passwordHash') && !this.isNew) {
      this.lastPasswordChange = new Date();
    }
    
    // Use bcrypt.hash with salt rounds directly (faster than genSalt + hash)
    this.passwordHash = await bcrypt.hash(this.passwordHash, 8);
  }
  
  next();
});

// Compare password method
userSchema.methods.matchPassword = async function(enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.passwordHash);
};

// Role checking methods
userSchema.methods.isAdmin = function() {
  return this.role === 'admin';
};

userSchema.methods.isUser = function() {
  return this.role === 'user';
};

userSchema.methods.hasRole = function(role) {
  return this.role === role;
};

userSchema.methods.canAccessResource = function(resourceUserId) {
  // Admin can access anything
  if (this.isAdmin()) {
    return true;
  }
  
  // User can access their own resources
  return this._id.toString() === resourceUserId.toString();
};

module.exports = mongoose.model('User', userSchema);
