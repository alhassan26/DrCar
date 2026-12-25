const mongoose = require('mongoose');

const carSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Car name is required'],
    trim: true,
    minlength: [2, 'Name must be at least 2 characters'],
    maxlength: [100, 'Name cannot exceed 100 characters'],
    validate: {
      validator: function(v) {
        return /^[a-zA-Z0-9\s\-\.]+$/.test(v);
      },
      message: 'Name can only contain letters, numbers, spaces, hyphens, and periods'
    }
  },
  brandId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Brand',
    required: [true, 'Brand is required'],
    validate: {
      validator: async function(v) {
        const Brand = require('./Brand');
        const brand = await Brand.findById(v);
        return !!brand;
      },
      message: 'Brand does not exist'
    }
  },
  categoryId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Category',
    required: [true, 'Category is required'],
    validate: {
      validator: async function(v) {
        const Category = require('./Category');
        const category = await Category.findById(v);
        return !!category;
      },
      message: 'Category does not exist'
    }
  },
  price: {
    type: Number,
    required: [true, 'Price is required'],
    min: [1, 'Price must be at least $1'],
    max: [10000000, 'Price cannot exceed $10,000,000'],
    validate: {
      validator: function(v) {
        return typeof v === 'number' && !isNaN(v) && isFinite(v);
      },
      message: 'Price must be a valid number'
    }
  },
  year: {
    type: Number,
    required: [true, 'Year is required'],
    min: [1900, 'Year must be after 1900'],
    max: [new Date().getFullYear() + 2, 'Year cannot be more than 2 years in the future'],
    validate: {
      validator: function(v) {
        return Number.isInteger(v);
      },
      message: 'Year must be a whole number'
    }
  },
  description: {
    type: String,
    trim: true,
    maxlength: [1000, 'Description cannot exceed 1000 characters']
  },
  specifications: {
    engine: {
      type: String,
      trim: true,
      maxlength: [100, 'Engine description cannot exceed 100 characters']
    },
    transmission: {
      type: String,
      trim: true,
      default: 'Manual',
      validate: {
        validator: function(v) {
          return v && typeof v === 'string' && v.trim().length >= 2 && v.trim().length <= 50;
        },
        message: 'Transmission type must be a string between 2 and 50 characters'
      }
    },
    fuelType: {
      type: String,
      trim: true,
      default: 'Gasoline',
      validate: {
        validator: function(v) {
          return !v || (typeof v === 'string' && v.trim().length >= 2 && v.trim().length <= 50);
        },
        message: 'Fuel type must be a string between 2 and 50 characters'
      }
    },
    horsepower: {
      type: Number,
      min: [1, 'Horsepower must be a positive number'],
      validate: {
        validator: function(v) {
          return v === null || v === undefined || (Number.isInteger(v) && v > 0);
        },
        message: 'Horsepower must be a positive whole number'
      }
    },
    torque: {
      type: Number,
      min: [1, 'Torque must be a positive number'],
      validate: {
        validator: function(v) {
          return v === null || v === undefined || (Number.isInteger(v) && v > 0);
        },
        message: 'Torque must be a positive whole number'
      }
    },
    mileage: {
      type: Number,
      min: [0, 'Mileage cannot be negative'],
      validate: {
        validator: function(v) {
          return v === null || v === undefined || (typeof v === 'number' && v >= 0);
        },
        message: 'Mileage must be a positive number'
      }
    },
    seats: {
      type: Number,
      min: [1, 'Must have at least 1 seat'],
      default: 4,
      validate: {
        validator: function(v) {
          return Number.isInteger(v) && v >= 1;
        },
        message: 'Seats must be a positive whole number'
      }
    },
    colorOptions: {
      type: [String],
      validate: {
        validator: function(v) {
          return !v || (Array.isArray(v) && v.every(color => 
            typeof color === 'string' && color.trim().length >= 2 && color.trim().length <= 30
          ));
        },
        message: 'Color options must be an array of strings (2-30 characters each)'
      }
    }
  },
  features: {
    type: [String],
    validate: {
      validator: function(v) {
        return !v || (Array.isArray(v) && v.every(feature => 
          typeof feature === 'string' && feature.trim().length >= 2 && feature.trim().length <= 100
        ));
      },
      message: 'Features must be an array of strings (2-100 characters each)'
    }
  },
  mainImage: {
    type: String,
    required: [true, 'Main image is required'],
    trim: true,
    validate: {
      validator: function(v) {
        if (!v || !v.trim()) return false;
        // Allow both URLs and file paths
        try {
          new URL(v);
          return true;
        } catch (error) {
          // If not a valid URL, check if it's a valid file path
          return /^\/uploads\//.test(v) || /^[a-zA-Z0-9\-_\.]+\.(jpg|jpeg|png|gif|webp)$/i.test(v);
        }
      },
      message: 'Main image must be a valid URL or file path'
    }
  },
  imagePublicId: {
    type: String,
    trim: true
  },
  gallery: {
    type: [String],
    validate: {
      validator: function(v) {
        return !v || (Array.isArray(v) && v.every(url => {
          if (!url || typeof url !== 'string') return false;
          try {
            new URL(url);
            return true;
          } catch (error) {
            return /^\/uploads\//.test(url) || /^[a-zA-Z0-9\-_\.]+\.(jpg|jpeg|png|gif|webp)$/i.test(url);
          }
        }));
      },
      message: 'Gallery must be an array of valid URLs or file paths'
    }
  },
  galleryPublicIds: {
    type: [String],
    default: []
  },
  featured: {
    type: Boolean,
    default: false
  }
}, {
  timestamps: true
});

// Add text index for search
carSchema.index({ name: 'text' });
carSchema.index({ brandId: 1 });
carSchema.index({ categoryId: 1 });
carSchema.index({ createdAt: -1 });

// Note: Population is handled explicitly in controllers for better control

module.exports = mongoose.model('Car', carSchema);
