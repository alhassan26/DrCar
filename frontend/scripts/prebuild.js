#!/usr/bin/env node

/**
 * Pre-build script for EAS builds
 * Ensures all necessary configurations are in place
 */

const fs = require('fs');
const path = require('path');

console.log('🔧 Running pre-build checks...');

// Check if required files exist
const requiredFiles = [
  'app.config.js',
  'eas.json',
  'package.json',
  'assets/images/andriod-icon.png',
  'assets/images/CarSplash.jpg'
];

let allFilesExist = true;

requiredFiles.forEach(file => {
  const filePath = path.join(__dirname, '..', file);
  if (!fs.existsSync(filePath)) {
    console.error(`❌ Missing required file: ${file}`);
    allFilesExist = false;
  } else {
    console.log(`✅ Found: ${file}`);
  }
});

// Check environment variables
const requiredEnvVars = [
  'EXPO_PUBLIC_API_BASE_URL',
  'EXPO_PUBLIC_GOOGLE_CLIENT_ID'
];

// Load .env before checking build-time configuration
require('dotenv').config();

// Fail early if public build-time configuration is missing
requiredEnvVars.forEach(envVar => {
  if (!process.env[envVar]) {
    console.error(`❌ Missing required environment variable: ${envVar}`);
    allFilesExist = false;
  }
});

const packageJson = require('../package.json');
console.log(`📦 App: ${packageJson.name} v${packageJson.version}`);

// Check app.config.js for EAS project ID
try {
  // Load app.config.js with environment variables
  require('dotenv').config();
  delete require.cache[require.resolve('../app.config.js')];
  const appConfigModule = require('../app.config.js');
  const appConfig = appConfigModule.default || appConfigModule;
  
  if (appConfig.expo?.extra?.eas?.projectId) {
    console.log(`✅ EAS Project ID: ${appConfig.expo.extra.eas.projectId}`);
  } else {
    console.error('❌ Missing EAS_PROJECT_ID. Add it to .env (see .env.example).');
    allFilesExist = false;
  }
} catch (error) {
  console.error('❌ Error reading app.config.js:', error.message);
  allFilesExist = false;
}

if (allFilesExist) {
  console.log('✅ All pre-build checks passed!');
  console.log('🚀 Ready for EAS build');
} else {
  console.error('❌ Pre-build checks failed. Please fix the issues above.');
  process.exit(1);
}
