const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

// Connect to local database
const connectToLocal = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('Connected to local MongoDB');
  } catch (error) {
    console.error('Error connecting to local database:', error);
    process.exit(1);
  }
};

// Export all collections
const exportData = async () => {
  try {
    await connectToLocal();
    
    const db = mongoose.connection.db;
    const collections = await db.listCollections().toArray();
    
    const exportData = {};
    
    for (const collection of collections) {
      const collectionName = collection.name;
      console.log(`Exporting collection: ${collectionName}`);
      
      const data = await db.collection(collectionName).find({}).toArray();
      exportData[collectionName] = data;
      
      console.log(`Exported ${data.length} documents from ${collectionName}`);
    }
    
    // Save to JSON file
    const backupDir = path.join(__dirname, '..', 'backup');
    if (!fs.existsSync(backupDir)) {
      fs.mkdirSync(backupDir, { recursive: true });
    }
    
    const exportPath = path.join(backupDir, 'database-export.json');
    fs.writeFileSync(exportPath, JSON.stringify(exportData, null, 2));
    
    console.log(`\nExport completed successfully!`);
    console.log(`Data exported to: ${exportPath}`);
    console.log(`Collections exported: ${Object.keys(exportData).join(', ')}`);
    
    // Show collection stats
    console.log('\nCollection Statistics:');
    for (const [collectionName, data] of Object.entries(exportData)) {
      console.log(`  ${collectionName}: ${data.length} documents`);
    }
    
  } catch (error) {
    console.error('Error exporting data:', error);
  } finally {
    await mongoose.connection.close();
    console.log('\nConnection closed');
  }
};

exportData();
