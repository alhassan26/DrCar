const mongoose = require('mongoose');

// Ensure the URI points to the car-dealership database
const getDatabaseURI = () => {
  const uri = process.env.MONGODB_URI;
  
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

const connectDB = async () => {
  try {
    const DATABASE_URI = getDatabaseURI();
    const conn = await mongoose.connect(DATABASE_URI);
    console.log(`MongoDB Connected: ${conn.connection.host}`);
    console.log(`Database: ${conn.connection.name}`);
  } catch (error) {
    console.error('Database connection error:', error.message);
    process.exit(1);
  }
};

module.exports = connectDB;
