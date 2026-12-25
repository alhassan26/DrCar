const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

// Use environment variable for connection string and ensure car-dealership database
const ATLAS_URI = process.env.MONGODB_URI;

// Ensure the URI points to the car-dealership database
const getDatabaseURI = () => {
  const uri = ATLAS_URI;
  
  // Check if URI already has a database name
  if (uri.includes('mongodb+srv://')) {
    // For MongoDB Atlas URIs, add database name before query parameters
    const parts = uri.split('?');
    const baseUri = parts[0];
    const queryParams = parts[1] ? '?' + parts[1] : '';
    
    // If the URI doesn't end with a database name, add car-dealership
    if (baseUri.endsWith('.mongodb.net/') || baseUri.endsWith('.mongodb.net')) {
      return baseUri.replace(/\/?$/, '/car-dealership') + queryParams;
    }
    return uri;
  } else if (uri.includes('mongodb://')) {
    // For standard MongoDB URIs
    const parts = uri.split('?');
    const baseUri = parts[0];
    const queryParams = parts[1] ? '?' + parts[1] : '';
    
    if (baseUri.endsWith('/') || !baseUri.split('/').pop()) {
      return baseUri.replace(/\/?$/, '/car-dealership') + queryParams;
    }
    return uri;
  }
  
  return uri;
};

const DATABASE_URI = getDatabaseURI();

// Connect to Atlas
const connectToAtlas = async () => {
  try {
    await mongoose.connect(DATABASE_URI);
    console.log('Connected to MongoDB Atlas');
    console.log('Database URI:', DATABASE_URI.replace(/\/\/[^:]+:[^@]+@/, '//***:***@')); // Hide credentials
  } catch (error) {
    console.error('Error connecting to Atlas:', error);
    process.exit(1);
  }
};

// Test connection first
const testConnection = async () => {
  console.log('Testing connection to MongoDB Atlas...');
  
  try {
    await connectToAtlas();
    
    // Test database operations
    const db = mongoose.connection.db;
    const admin = db.admin();
    const status = await admin.ping();
    
    console.log('✅ Connection successful!');
    console.log('Database name:', db.databaseName);
    
    // List existing collections
    const collections = await db.listCollections().toArray();
    console.log('Existing collections:', collections.map(c => c.name));
    
    return true;
  } catch (error) {
    console.error('❌ Connection failed:', error.message);
    return false;
  }
};

// Import data to Atlas
const importData = async () => {
  const exportPath = path.join(__dirname, '..', 'backup', 'database-export.json');
  
  if (!fs.existsSync(exportPath)) {
    console.error('Export file not found:', exportPath);
    return;
  }
  
  try {
    const exportData = JSON.parse(fs.readFileSync(exportPath, 'utf8'));
    const db = mongoose.connection.db;
    
    console.log('\nStarting data import...');
    
    let totalImported = 0;
    
    for (const [collectionName, documents] of Object.entries(exportData)) {
      if (collectionName === 'system.profile') {
        console.log(`Skipping system collection: ${collectionName}`);
        continue;
      }
      
      if (documents.length === 0) {
        console.log(`Skipping empty collection: ${collectionName}`);
        continue;
      }
      
      console.log(`\nImporting collection: ${collectionName} (${documents.length} documents)`);
      
      try {
        // Drop existing collection if it exists
        const collections = await db.listCollections({ name: collectionName }).toArray();
        if (collections.length > 0) {
          await db.collection(collectionName).drop();
          console.log(`  Dropped existing collection: ${collectionName}`);
        }
        
        // Insert documents
        if (documents.length > 0) {
          const result = await db.collection(collectionName).insertMany(documents);
          console.log(`  ✅ Imported ${result.insertedCount} documents to ${collectionName}`);
          totalImported += result.insertedCount;
        }
      } catch (error) {
        console.error(`  ❌ Error importing ${collectionName}:`, error.message);
      }
    }
    
    console.log(`\n🎉 Import completed!`);
    console.log(`Total documents imported: ${totalImported}`);
    
    // Verify import
    console.log('\nVerifying import...');
    const collections = await db.listCollections().toArray();
    for (const collection of collections) {
      const count = await db.collection(collection.name).countDocuments();
      console.log(`  ${collection.name}: ${count} documents`);
    }
    
  } catch (error) {
    console.error('Error importing data:', error);
  }
};

// Main execution
const main = async () => {
  console.log('MongoDB Database Import Tool');
  console.log('===========================');
  
  if (!ATLAS_URI) {
    console.error('❌ MONGODB_URI environment variable not set');
    console.log('Please ensure your .env file contains the MongoDB connection string');
    process.exit(1);
  }
  
  console.log('Target database: car-dealership');
  console.log('Connection URI:', DATABASE_URI.replace(/\/\/[^:]+:[^@]+@/, '//***:***@'));
  
  // Test connection first
  const connectionSuccess = await testConnection();
  
  if (!connectionSuccess) {
    process.exit(1);
  }
  
  // Check if backup file exists
  const exportPath = path.join(__dirname, '..', 'backup', 'database-export.json');
  if (!fs.existsSync(exportPath)) {
    console.error('❌ Backup file not found:', exportPath);
    console.log('Please run export-data.js first to create a backup');
    process.exit(1);
  }
  
  console.log('\n⚠️  This will replace all existing data in the database.');
  console.log('Make sure you have a backup of any existing data.');
  console.log('Proceeding with import...\n');
  
  await importData();
  
  await mongoose.connection.close();
  console.log('\nConnection closed');
};

main().catch(console.error);
