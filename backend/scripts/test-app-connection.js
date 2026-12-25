const connectDB = require('../src/config/database');
require('dotenv').config();

const testAppConnection = async () => {
  console.log('Testing Car Dealership App connection to MongoDB Atlas...');
  console.log('=====================================');
  
  try {
    // Use the app's own connection function
    await connectDB();
    
    console.log('✅ App successfully connected to MongoDB Atlas!');
    console.log('✅ Database configuration is working correctly');
    
    // Test some basic operations
    const mongoose = require('mongoose');
    const db = mongoose.connection.db;
    
    // List collections
    const collections = await db.listCollections().toArray();
    console.log('\n📊 Available collections:');
    
    for (const collection of collections) {
      const count = await db.collection(collection.name).countDocuments();
      console.log(`  - ${collection.name}: ${count} documents`);
    }
    
    console.log('\n🎉 Migration successful! Your app is now connected to MongoDB Atlas.');
    
  } catch (error) {
    console.error('❌ Connection failed:', error.message);
    
    if (error.message.includes('IP') && error.message.includes('whitelist')) {
      console.log('\n📝 Make sure your IP is whitelisted in MongoDB Atlas Network Access settings.');
    }
    
    process.exit(1);
  } finally {
    // Close connection
    const mongoose = require('mongoose');
    if (mongoose.connection.readyState === 1) {
      await mongoose.connection.close();
      console.log('\nConnection closed');
    }
  }
};

testAppConnection();
