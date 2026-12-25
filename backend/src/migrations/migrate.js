const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');

/**
 * Simple migration runner for database migrations
 * Usage: node migrate.js [up|down] [migration-name]
 */

async function runMigration(direction = 'up', migrationName = null) {
  try {
    // Connect to database
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/carshow');
      console.log('Connected to database');
    }

    const migrationsDir = __dirname;
    let migrationFiles = [];

    if (migrationName) {
      // Run specific migration
      const migrationFile = `${migrationName}.js`;
      const migrationPath = path.join(migrationsDir, migrationFile);
      
      if (!fs.existsSync(migrationPath)) {
        throw new Error(`Migration file not found: ${migrationFile}`);
      }
      
      migrationFiles = [migrationFile];
    } else {
      // Run all migrations
      migrationFiles = fs.readdirSync(migrationsDir)
        .filter(file => file.endsWith('.js') && file !== 'migrate.js')
        .sort();
    }

    console.log(`Running ${direction} migrations...`);
    console.log(`Migrations to run: ${migrationFiles.join(', ')}`);

    for (const file of migrationFiles) {
      const migrationPath = path.join(migrationsDir, file);
      const migration = require(migrationPath);
      
      console.log(`\n--- Running ${direction} for ${file} ---`);
      
      if (typeof migration[direction] !== 'function') {
        console.warn(`Warning: ${file} does not have a ${direction} function`);
        continue;
      }
      
      const result = await migration[direction]();
      console.log(`✓ ${file} ${direction} completed`);
      
      if (result) {
        console.log('Result:', result);
      }
    }

    console.log(`\n✓ All ${direction} migrations completed successfully`);
    
  } catch (error) {
    console.error(`\n✗ Migration failed:`, error.message);
    throw error;
  } finally {
    // Close database connection
    if (mongoose.connection.readyState !== 0) {
      await mongoose.connection.close();
      console.log('Database connection closed');
    }
  }
}

// Command line interface
if (require.main === module) {
  const [,, direction, migrationName] = process.argv;
  
  if (!direction || !['up', 'down'].includes(direction)) {
    console.log('Usage: node migrate.js [up|down] [migration-name]');
    console.log('Examples:');
    console.log('  node migrate.js up                    # Run all up migrations');
    console.log('  node migrate.js down                  # Run all down migrations');
    console.log('  node migrate.js up 001_add_oauth_fields   # Run specific migration');
    process.exit(1);
  }
  
  runMigration(direction, migrationName)
    .then(() => {
      console.log('Migration process completed');
      process.exit(0);
    })
    .catch((error) => {
      console.error('Migration process failed:', error);
      process.exit(1);
    });
}

module.exports = { runMigration };