# Database Management Scripts

This folder contains scripts for database export, import, and testing operations.

## Scripts Overview

### `export-data.js`
**Purpose:** Export all data from the current database (specified in MONGODB_URI)
**Usage:** `node scripts/export-data.js`
**Output:** Creates `backup/database-export.json` with all collections and documents

### `import-data.js`
**Purpose:** Import data from backup file to the current database (specified in MONGODB_URI)
**Usage:** `node scripts/import-data.js`
**Prerequisites:** Requires `backup/database-export.json` file
**⚠️ Warning:** This will replace all existing data in the target database

### `test-app-connection.js`
**Purpose:** Test the app's database connection and verify collections
**Usage:** `node scripts/test-app-connection.js`
**Output:** Shows connection status and collection statistics

## Usage Notes

- All scripts use the `MONGODB_URI` from your `.env` file
- Make sure to run `npm install` before using these scripts
- Always backup your data before running import operations
- These scripts are safe to keep for future database management tasks

## Migration History

These scripts were created during the MongoDB Atlas migration on September 23, 2025:
- Successfully migrated 701 documents from local MongoDB to Atlas
- Migration completed without data loss
- All app functionality verified with new Atlas connection
