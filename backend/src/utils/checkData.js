const mongoose = require('mongoose');
require('dotenv').config();

// Import models
const User = require('../models/User');
const Car = require('../models/Car');
const Category = require('../models/Category');
const Brand = require('../models/Brand');
const Notification = require('../models/Notification');

// Connect to database
const connectDB = require('../config/database');

async function checkDatabaseData() {
  try {
    console.log('🔍 Checking database data...');
    
    // Connect to database
    await connectDB();
    
    // Check each collection
    const userCount = await User.countDocuments();
    const carCount = await Car.countDocuments();
    const categoryCount = await Category.countDocuments();
    const brandCount = await Brand.countDocuments();
    const notificationCount = await Notification.countDocuments();
    
    console.log('\n📊 Current Database Status:');
    console.log(`   👥 Users: ${userCount}`);
    console.log(`   📂 Categories: ${categoryCount}`);
    console.log(`   🏷️  Brands: ${brandCount}`);
    console.log(`   🚗 Cars: ${carCount}`);
    console.log(`   🔔 Notifications: ${notificationCount}`);
    
    if (userCount === 0) {
      console.log('\n❌ Database appears to be empty. Running seeder...');
      const seedData = require('../seeders/seedData');
      await seedData();
    } else {
      console.log('\n✅ Database contains data!');
      
      // Show sample data
      const adminUser = await User.findOne({ role: 'admin' });
      const featuredCars = await Car.find({ isFeatured: true }).populate('brand category').limit(3);
      
      if (adminUser) {
        console.log(`\n🔑 Admin Login: ${adminUser.email} / admin123456`);
      }
      
      if (featuredCars.length > 0) {
        console.log('\n🌟 Featured Cars:');
        featuredCars.forEach(car => {
          console.log(`   • ${car.name} - $${car.price.toLocaleString()}`);
        });
      }
    }
    
    process.exit(0);
    
  } catch (error) {
    console.error('❌ Error checking database:', error);
    process.exit(1);
  }
}

checkDatabaseData();
