const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
require('dotenv').config();

// Import models
const User = require('../models/User');
const Car = require('../models/Car');
const Category = require('../models/Category');
const Brand = require('../models/Brand');
const Notification = require('../models/Notification');

// Connect to database
const connectDB = require('../config/database');

// Sample data
const categories = [
  {
    name: 'SUV',
    description: 'Sport Utility Vehicles - Perfect for families and off-road adventures'
  },
  {
    name: 'Sedan',
    description: 'Classic four-door passenger cars with separate trunk compartment'
  },
  {
    name: 'Coupe',
    description: 'Two-door cars with sporty design and performance focus'
  },
  {
    name: 'Hatchback',
    description: 'Compact cars with rear door that opens upwards'
  },
  {
    name: 'Convertible',
    description: 'Cars with retractable roof for open-air driving experience'
  },
  {
    name: 'Pickup Truck',
    description: 'Utility vehicles with open cargo area in the back'
  }
];

const brands = [
  {
    name: 'BMW',
    logo: 'https://res.cloudinary.com/demo/image/upload/v1234567890/bmw-logo.png',
    description: 'German luxury vehicle manufacturer known for performance and innovation'
  },
  {
    name: 'Mercedes-Benz',
    logo: 'https://res.cloudinary.com/demo/image/upload/v1234567890/mercedes-logo.png',
    description: 'Premium German automotive brand synonymous with luxury and quality'
  },
  {
    name: 'Audi',
    logo: 'https://res.cloudinary.com/demo/image/upload/v1234567890/audi-logo.png',
    description: 'German luxury car manufacturer with cutting-edge technology'
  },
  {
    name: 'Toyota',
    logo: 'https://res.cloudinary.com/demo/image/upload/v1234567890/toyota-logo.png',
    description: 'Japanese automotive manufacturer known for reliability and efficiency'
  },
  {
    name: 'Honda',
    logo: 'https://res.cloudinary.com/demo/image/upload/v1234567890/honda-logo.png',
    description: 'Japanese manufacturer famous for dependable and fuel-efficient vehicles'
  },
  {
    name: 'Ford',
    logo: 'https://res.cloudinary.com/demo/image/upload/v1234567890/ford-logo.png',
    description: 'American automotive pioneer with a rich history of innovation'
  },
  {
    name: 'Porsche',
    logo: 'https://res.cloudinary.com/demo/image/upload/v1234567890/porsche-logo.png',
    description: 'German sports car manufacturer with legendary performance heritage'
  },
  {
    name: 'Tesla',
    logo: 'https://res.cloudinary.com/demo/image/upload/v1234567890/tesla-logo.png',
    description: 'Electric vehicle pioneer revolutionizing sustainable transportation'
  }
];

const users = [
  {
    name: 'Admin User',
    email: 'admin@drcar.com',
    passwordHash: 'admin123456',
    role: 'admin',
    isVerified: true,
    phone: '+1234567890'
  },
  {
    name: 'John Smith',
    email: 'john.smith@email.com',
    passwordHash: 'user123456',
    role: 'user',
    isVerified: true,
    phone: '+1987654321'
  },
  {
    name: 'Sarah Johnson',
    email: 'sarah.johnson@email.com',
    passwordHash: 'user123456',
    role: 'user',
    isVerified: true,
    phone: '+1122334455'
  },
  {
    name: 'Ahmed Al-Rashid',
    email: 'ahmed.rashid@email.com',
    passwordHash: 'user123456',
    role: 'user',
    isVerified: true,
    phone: '+966501234567'
  },
  {
    name: 'Emma Wilson',
    email: 'emma.wilson@email.com',
    passwordHash: 'user123456',
    role: 'user',
    isVerified: false,
    phone: '+1555666777'
  }
];

// This will be populated after categories and brands are created
let cars = [];

const notifications = [
  {
    title: 'Welcome to DR.Car!',
    message: 'Thank you for joining our car dealership platform. Explore our amazing collection of vehicles.',
    type: 'info',
    isGlobal: true
  },
  {
    title: 'New BMW X5 Added',
    message: 'Check out the latest BMW X5 2024 model now available in our inventory.',
    type: 'success',
    isGlobal: true
  },
  {
    title: 'Special Offer - 20% Off',
    message: 'Limited time offer: Get 20% off on all sedan models this month!',
    type: 'warning',
    isGlobal: true
  },
  {
    title: 'System Maintenance',
    message: 'Our system will undergo maintenance on Sunday from 2 AM to 4 AM.',
    type: 'error',
    isGlobal: true
  }
];

async function seedDatabase() {
  try {
    console.log('🌱 Starting database seeding...');
    
    // Connect to database
    await connectDB();
    
    // Clear existing data
    console.log('🗑️  Clearing existing data...');
    await Promise.all([
      User.deleteMany({}),
      Car.deleteMany({}),
      Category.deleteMany({}),
      Brand.deleteMany({}),
      Notification.deleteMany({})
    ]);
    
    // Seed Categories
    console.log('📂 Seeding categories...');
    const createdCategories = await Category.insertMany(categories);
    console.log(`✅ Created ${createdCategories.length} categories`);
    
    // Seed Brands
    console.log('🏷️  Seeding brands...');
    const createdBrands = await Brand.insertMany(brands);
    console.log(`✅ Created ${createdBrands.length} brands`);
    
    // Hash passwords for users
    console.log('👥 Seeding users...');
    const hashedUsers = await Promise.all(
      users.map(async (user) => ({
        ...user,
        passwordHash: await bcrypt.hash(user.passwordHash, 12)
      }))
    );
    const createdUsers = await User.insertMany(hashedUsers);
    console.log(`✅ Created ${createdUsers.length} users`);
    
    // Create cars with references to categories and brands
    const suvCategory = createdCategories.find(cat => cat.name === 'SUV');
    const sedanCategory = createdCategories.find(cat => cat.name === 'Sedan');
    const coupeCategory = createdCategories.find(cat => cat.name === 'Coupe');
    const hatchbackCategory = createdCategories.find(cat => cat.name === 'Hatchback');
    
    const bmwBrand = createdBrands.find(brand => brand.name === 'BMW');
    const mercedesBrand = createdBrands.find(brand => brand.name === 'Mercedes-Benz');
    const audiBrand = createdBrands.find(brand => brand.name === 'Audi');
    const toyotaBrand = createdBrands.find(brand => brand.name === 'Toyota');
    const hondaBrand = createdBrands.find(brand => brand.name === 'Honda');
    const porscheBrand = createdBrands.find(brand => brand.name === 'Porsche');
    const teslaBrand = createdBrands.find(brand => brand.name === 'Tesla');
    
    cars = [
      {
        name: 'BMW X5 2024',
        brandId: bmwBrand._id,
        categoryId: suvCategory._id,
        price: 75000,
        year: 2024,
        specifications: {
          engine: '3.0L Twin Turbo I6',
          transmission: 'Automatic',
          fuelType: 'Gasoline',
          horsepower: 335,
          torque: 330,
          mileage: 23,
          seats: 5,
          colorOptions: ['Alpine White', 'Jet Black', 'Storm Bay']
        },
        features: ['Panoramic Sunroof', 'Leather Seats', 'Navigation System', 'Backup Camera'],
        mainImage: 'https://res.cloudinary.com/demo/image/upload/v1234567890/bmw-x5.jpg',
        gallery: [
          'https://res.cloudinary.com/demo/image/upload/v1234567890/bmw-x5-interior.jpg',
          'https://res.cloudinary.com/demo/image/upload/v1234567890/bmw-x5-side.jpg'
        ],
        featured: true
      },
      {
        name: 'Mercedes-Benz C-Class 2024',
        brandId: mercedesBrand._id,
        categoryId: sedanCategory._id,
        price: 45000,
        year: 2024,
        specifications: {
          engine: '2.0L Turbo I4',
          transmission: 'Automatic',
          fuelType: 'Gasoline',
          horsepower: 255,
          torque: 273,
          mileage: 28,
          seats: 5,
          colorOptions: ['Polar White', 'Obsidian Black', 'Selenite Grey']
        },
        features: ['MBUX Infotainment', 'LED Headlights', 'Wireless Charging', 'Premium Audio'],
        mainImage: 'https://res.cloudinary.com/demo/image/upload/v1234567890/mercedes-c-class.jpg',
        gallery: [
          'https://res.cloudinary.com/demo/image/upload/v1234567890/mercedes-c-class-interior.jpg'
        ],
        featured: false
      },
      {
        name: 'Audi A4 2023',
        brandId: audiBrand._id,
        categoryId: sedanCategory._id,
        price: 42000,
        year: 2023,
        specifications: {
          engine: '2.0L TFSI',
          transmission: 'Automatic',
          fuelType: 'Gasoline',
          horsepower: 201,
          torque: 236,
          mileage: 31,
          seats: 5,
          colorOptions: ['Ibis White', 'Mythos Black', 'Florett Silver']
        },
        features: ['Virtual Cockpit', 'Quattro AWD', 'Bang & Olufsen Sound', 'Adaptive Cruise Control'],
        mainImage: 'https://res.cloudinary.com/demo/image/upload/v1234567890/audi-a4.jpg',
        gallery: [],
        featured: false
      },
      {
        name: 'Toyota Camry Hybrid 2024',
        brandId: toyotaBrand._id,
        categoryId: sedanCategory._id,
        price: 32000,
        year: 2024,
        specifications: {
          engine: '2.5L Hybrid I4',
          transmission: 'CVT',
          fuelType: 'Hybrid',
          horsepower: 208,
          torque: 163,
          mileage: 52,
          seats: 5,
          colorOptions: ['Super White', 'Midnight Black', 'Celestial Silver']
        },
        features: ['Toyota Safety Sense 2.0', 'Wireless Apple CarPlay', 'JBL Audio', 'Heated Seats'],
        mainImage: 'https://res.cloudinary.com/demo/image/upload/v1234567890/toyota-camry.jpg',
        gallery: [],
        featured: false
      },
      {
        name: 'Honda Civic Si 2024',
        brandId: hondaBrand._id,
        categoryId: sedanCategory._id,
        price: 28000,
        year: 2024,
        specifications: {
          engine: '1.5L Turbo I4',
          transmission: 'Manual',
          fuelType: 'Gasoline',
          horsepower: 200,
          torque: 192,
          mileage: 31,
          seats: 5,
          colorOptions: ['Championship White', 'Rallye Red', 'Sonic Gray Pearl']
        },
        features: ['Sport Mode', 'Limited Slip Differential', 'Bose Audio', 'Honda Sensing'],
        mainImage: 'https://res.cloudinary.com/demo/image/upload/v1234567890/honda-civic-si.jpg',
        gallery: [],
        featured: false
      },
      {
        name: 'Porsche 911 Carrera 2024',
        brandId: porscheBrand._id,
        categoryId: coupeCategory._id,
        price: 115000,
        year: 2024,
        specifications: {
          engine: '3.0L Twin Turbo Flat-6',
          transmission: 'Automatic',
          fuelType: 'Gasoline',
          horsepower: 379,
          torque: 331,
          mileage: 22,
          seats: 4,
          colorOptions: ['Guards Red', 'Jet Black Metallic', 'Carrara White Metallic']
        },
        features: ['Sport Chrono Package', 'PASM Suspension', 'Porsche Communication Management', 'Sport Exhaust'],
        mainImage: 'https://res.cloudinary.com/demo/image/upload/v1234567890/porsche-911.jpg',
        gallery: [],
        featured: false
      },
      {
        name: 'Tesla Model 3 Performance 2024',
        brandId: teslaBrand._id,
        categoryId: sedanCategory._id,
        price: 55000,
        year: 2024,
        specifications: {
          engine: 'Dual Motor Electric',
          transmission: 'Automatic',
          fuelType: 'Electric',
          horsepower: 450,
          torque: 471,
          mileage: 315, // Range in miles
          seats: 5,
          colorOptions: ['Pearl White', 'Solid Black', 'Midnight Silver Metallic']
        },
        features: ['Autopilot', 'Premium Interior', 'Supercharging', 'Over-the-Air Updates'],
        mainImage: 'https://res.cloudinary.com/demo/image/upload/v1234567890/tesla-model3.jpg',
        gallery: [],
        featured: false
      },
      {
        name: 'BMW 3 Series 2023',
        brandId: bmwBrand._id,
        categoryId: sedanCategory._id,
        price: 38000,
        year: 2023,
        specifications: {
          engine: '2.0L Twin Turbo I4',
          transmission: 'Automatic',
          fuelType: 'Gasoline',
          horsepower: 255,
          torque: 295,
          mileage: 26,
          seats: 5,
          colorOptions: ['Alpine White', 'Jet Black', 'Mineral Grey Metallic']
        },
        features: ['iDrive 7.0', 'Wireless Charging', 'Harman Kardon Audio', 'Active Driving Assistant'],
        mainImage: 'https://res.cloudinary.com/demo/image/upload/v1234567890/bmw-3series.jpg',
        gallery: [],
        featured: false
      }
    ];
    
    // Seed Cars
    console.log('🚗 Seeding cars...');
    const createdCars = await Car.insertMany(cars);
    console.log(`✅ Created ${createdCars.length} cars`);
    
    // Seed Notifications
    console.log('🔔 Seeding notifications...');
    const createdNotifications = await Notification.insertMany(notifications);
    console.log(`✅ Created ${createdNotifications.length} notifications`);
    
    console.log('\n🎉 Database seeding completed successfully!');
    console.log('\n📊 Summary:');
    console.log(`   👥 Users: ${createdUsers.length} (1 admin, ${createdUsers.length - 1} regular users)`);
    console.log(`   📂 Categories: ${createdCategories.length}`);
    console.log(`   🏷️  Brands: ${createdBrands.length}`);
    console.log(`   🚗 Cars: ${createdCars.length}`);
    console.log(`   🔔 Notifications: ${createdNotifications.length}`);
    
    console.log('\n🔑 Login Credentials:');
    console.log('   Admin: admin@drcar.com / admin123456');
    console.log('   User: john.smith@email.com / user123456');
    
    process.exit(0);
    
  } catch (error) {
    console.error('❌ Error seeding database:', error);
    process.exit(1);
  }
}

// Run seeder if called directly
if (require.main === module) {
  seedDatabase();
}

module.exports = seedDatabase;
