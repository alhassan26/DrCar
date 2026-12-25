const mongoose = require('mongoose');
const User = require('../models/User');

/**
 * Migration: Add Google OAuth fields to existing users
 * This migration adds googleId and authProvider fields to existing users
 * and sets default values for backward compatibility
 */

async function up() {
  console.log('Starting migration: Add OAuth fields to User model...');
  
  try {
    // Connect to database if not already connected
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/carshow');
    }

    // Update all existing users to have authProvider set to 'local'
    // and ensure they don't have googleId set
    const result = await User.updateMany(
      { 
        $or: [
          { authProvider: { $exists: false } },
          { googleId: { $exists: false } }
        ]
      },
      { 
        $set: { 
          authProvider: 'local'
        },
        $unset: {
          googleId: ""
        }
      }
    );

    console.log(`Migration completed successfully. Updated ${result.modifiedCount} users.`);
    
    // Verify the migration
    const totalUsers = await User.countDocuments();
    const localUsers = await User.countDocuments({ authProvider: 'local' });
    const googleUsers = await User.countDocuments({ authProvider: 'google' });
    
    console.log(`Total users: ${totalUsers}`);
    console.log(`Local auth users: ${localUsers}`);
    console.log(`Google auth users: ${googleUsers}`);
    
    return {
      success: true,
      modifiedCount: result.modifiedCount,
      totalUsers,
      localUsers,
      googleUsers
    };
    
  } catch (error) {
    console.error('Migration failed:', error);
    throw error;
  }
}

async function down() {
  console.log('Starting rollback: Remove OAuth fields from User model...');
  
  try {
    // Connect to database if not already connected
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/carshow');
    }

    // Remove the new fields from all users
    const result = await User.updateMany(
      {},
      { 
        $unset: { 
          authProvider: "",
          googleId: ""
        }
      }
    );

    console.log(`Rollback completed successfully. Updated ${result.modifiedCount} users.`);
    
    return {
      success: true,
      modifiedCount: result.modifiedCount
    };
    
  } catch (error) {
    console.error('Rollback failed:', error);
    throw error;
  }
}

// Allow running this migration directly
if (require.main === module) {
  const command = process.argv[2];
  
  if (command === 'up') {
    up()
      .then(() => {
        console.log('Migration completed successfully');
        process.exit(0);
      })
      .catch((error) => {
        console.error('Migration failed:', error);
        process.exit(1);
      });
  } else if (command === 'down') {
    down()
      .then(() => {
        console.log('Rollback completed successfully');
        process.exit(0);
      })
      .catch((error) => {
        console.error('Rollback failed:', error);
        process.exit(1);
      });
  } else {
    console.log('Usage: node 001_add_oauth_fields.js [up|down]');
    process.exit(1);
  }
}

module.exports = { up, down };