const Car = require('../models/Car');
const { uploadImage, deleteImage } = require('../config/cloudinary');
const { body, validationResult } = require('express-validator');

// Enhanced utility function to ensure proper image URLs with validation
const ensureImageUrl = (imageUrl, fallback = null) => {
  if (!imageUrl || typeof imageUrl !== 'string') return fallback;
  
  const trimmedUrl = imageUrl.trim();
  if (!trimmedUrl) return fallback;
  
  // If it's already a full URL, validate and return
  if (trimmedUrl.startsWith('http://') || trimmedUrl.startsWith('https://')) {
    try {
      new URL(trimmedUrl); // Validate URL format
      return trimmedUrl;
    } catch (error) {
      console.warn(`Invalid image URL format: ${trimmedUrl}`);
      return fallback;
    }
  }
  
  // If it's a relative path starting with /uploads/, construct full URL
  if (trimmedUrl.startsWith('/uploads/')) {
    const baseUrl = process.env.BASE_URL || 'http://localhost:5000';
    return `${baseUrl}${trimmedUrl}`;
  }
  
  // If it's just a filename (no path separators), construct uploads URL
  if (!trimmedUrl.includes('/') && !trimmedUrl.includes('\\')) {
    const baseUrl = process.env.BASE_URL || 'http://localhost:5000';
    return `${baseUrl}/uploads/${trimmedUrl}`;
  }
  
  // If it's a relative path not starting with /uploads/, assume it's in uploads
  if (!trimmedUrl.startsWith('http') && !trimmedUrl.startsWith('/uploads/')) {
    const baseUrl = process.env.BASE_URL || 'http://localhost:5000';
    const cleanPath = trimmedUrl.startsWith('/') ? trimmedUrl.substring(1) : trimmedUrl;
    return `${baseUrl}/uploads/${cleanPath}`;
  }
  
  return trimmedUrl;
};

// Enhanced utility function to process car data for consistent response with validation
const processCarData = (car) => {
  if (!car) return null;
  
  const carObj = car.toObject ? car.toObject() : car;
  
  // Validate required fields and provide safe fallbacks
  const processedCar = {
    ...carObj,
    // Ensure required fields have valid values
    name: carObj.name?.trim() || 'Unnamed Car',
    price: typeof carObj.price === 'number' && carObj.price > 0 ? carObj.price : 0,
    year: typeof carObj.year === 'number' && carObj.year >= 1900 ? carObj.year : new Date().getFullYear(),
    description: carObj.description?.trim() || '',
    
    // Enhanced image handling with multiple fallback options
    mainImage: ensureImageUrl(
      carObj.mainImage, 
      'https://images.unsplash.com/photo-1494976388531-d1058494cdd8?w=800&h=600&fit=crop&crop=center'
    ),
    gallery: Array.isArray(carObj.gallery) 
      ? carObj.gallery.map(img => ensureImageUrl(img)).filter(Boolean) 
      : [],
    
    // Enhanced specifications with comprehensive defaults and validation
    specifications: {
      engine: carObj.specifications?.engine?.trim() || 'Engine info not available',
      transmission: (carObj.specifications?.transmission && typeof carObj.specifications.transmission === 'string' && carObj.specifications.transmission.trim().length >= 2)
        ? carObj.specifications.transmission.trim()
        : 'Manual',
      fuelType: (carObj.specifications?.fuelType && typeof carObj.specifications.fuelType === 'string' && carObj.specifications.fuelType.trim().length >= 2)
        ? carObj.specifications.fuelType.trim()
        : 'Gasoline',
      horsepower: typeof carObj.specifications?.horsepower === 'number' && carObj.specifications.horsepower > 0 
        ? carObj.specifications.horsepower 
        : null, // Use null instead of 0 to indicate unknown
      torque: typeof carObj.specifications?.torque === 'number' && carObj.specifications.torque > 0 
        ? carObj.specifications.torque 
        : null,
      mileage: typeof carObj.specifications?.mileage === 'number' && carObj.specifications.mileage >= 0 
        ? carObj.specifications.mileage 
        : null,
      seats: typeof carObj.specifications?.seats === 'number' && carObj.specifications.seats >= 1 && carObj.specifications.seats <= 8
        ? carObj.specifications.seats 
        : 4,
      colorOptions: Array.isArray(carObj.specifications?.colorOptions) 
        ? carObj.specifications.colorOptions.filter(color => color && typeof color === 'string' && color.trim())
        : []
    },
    
    // Enhanced features handling
    features: Array.isArray(carObj.features) 
      ? carObj.features.filter(feature => feature && typeof feature === 'string' && feature.trim())
      : [],
    
    // Enhanced brand and category name handling with validation
    brandName: carObj.brandId?.name?.trim() || 
               carObj.brand?.name?.trim() || 
               (typeof carObj.brand === 'string' ? carObj.brand.trim() : null) ||
               carObj.brandName?.trim() || 
               'Brand not specified',
               
    categoryName: carObj.categoryId?.name?.trim() || 
                  carObj.category?.name?.trim() || 
                  (typeof carObj.category === 'string' ? carObj.category.trim() : null) ||
                  carObj.categoryName?.trim() || 
                  'Category not specified',
    
    // Add data quality indicators
    dataQuality: {
      hasValidImage: Boolean(carObj.mainImage && carObj.mainImage.trim()),
      hasSpecs: Boolean(carObj.specifications && Object.keys(carObj.specifications).length > 0),
      hasFeatures: Boolean(carObj.features && Array.isArray(carObj.features) && carObj.features.length > 0),
      hasGallery: Boolean(carObj.gallery && Array.isArray(carObj.gallery) && carObj.gallery.length > 0),
      isComplete: Boolean(
        carObj.name?.trim() && 
        carObj.price > 0 && 
        carObj.year >= 1900 && 
        carObj.mainImage?.trim() &&
        (carObj.brandId?.name || carObj.brand?.name || carObj.brand) &&
        (carObj.categoryId?.name || carObj.category?.name || carObj.category)
      )
    }
  };
  
  return processedCar;
};

// @desc    Get all cars
// @route   GET /api/cars
// @access  Public
const getCars = async (req, res, next) => {
  try {
    const { 
      brandId, 
      categoryId, 
      featured, 
      search, 
      page = 1, 
      limit = 1000 // Increased default limit to show all cars
    } = req.query;
    
    let query = {};
    
    // Handle search query - search by car name
    if (search && search.trim()) {
      query.name = { $regex: search.trim(), $options: 'i' };
    }
    
    // Handle brand filtering by ID
    if (brandId) {
      // Validate ObjectId format
      if (!brandId.match(/^[0-9a-fA-F]{24}$/)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid brand ID format',
          data: [],
          pagination: {
            page: parseInt(page),
            limit: parseInt(limit),
            total: 0,
            totalPages: 0,
            hasNext: false,
            hasPrev: false
          }
        });
      }
      query.brandId = brandId;
    }
    
    // Handle category filtering by ID
    if (categoryId) {
      // Validate ObjectId format
      if (!categoryId.match(/^[0-9a-fA-F]{24}$/)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid category ID format',
          data: [],
          pagination: {
            page: parseInt(page),
            limit: parseInt(limit),
            total: 0,
            totalPages: 0,
            hasNext: false,
            hasPrev: false
          }
        });
      }
      query.categoryId = categoryId;
    }
    
    // Handle featured filter
    if (featured === 'true') {
      query.featured = true;
    }

    // Calculate pagination
    const pageNum = Math.max(1, parseInt(page));
    const limitNum = Math.min(1000, Math.max(1, parseInt(limit))); // Max 1000 items per page for home screen
    const skip = (pageNum - 1) * limitNum;

    // Execute query with population
    const cars = await Car.find(query)
      .populate('brandId', 'name logo')
      .populate('categoryId', 'name')
      .limit(limitNum)
      .skip(skip)
      .sort({ createdAt: -1 });

    const total = await Car.countDocuments(query);
    const totalPages = Math.ceil(total / limitNum);

    res.json({
      success: true,
      data: cars.map(car => processCarData(car)),
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages,
        hasNext: pageNum < totalPages,
        hasPrev: pageNum > 1
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get featured cars for hero section
// @route   GET /api/cars/featured
// @access  Public
const getFeaturedCars = async (req, res, next) => {
  try {
    // Remove all limits - return all featured cars
    
    // First try to get featured cars
    let featuredCars = await Car.find({ featured: true })
      .populate('brandId', 'name logo')
      .populate('categoryId', 'name')
      .sort({ createdAt: -1 });

    // If no featured cars found, fallback to newest cars (limit to 5 for fallback only)
    if (featuredCars.length === 0) {
      featuredCars = await Car.find({})
        .populate('brandId', 'name logo')
        .populate('categoryId', 'name')
        .sort({ createdAt: -1 })
        .limit(5); // Only limit fallback cars
    }

    // Process all featured cars
    const processedCars = featuredCars.map(car => processCarData(car));

    res.json({
      success: true,
      data: processedCars,
      count: processedCars.length,
      fallback: featuredCars.length > 0 && !featuredCars[0].featured
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get single car
// @route   GET /api/cars/:id
// @access  Public
const getCar = async (req, res, next) => {
  try {
    // Validate ObjectId format
    if (!req.params.id.match(/^[0-9a-fA-F]{24}$/)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid car ID format'
      });
    }

    const car = await Car.findById(req.params.id)
      .populate('brandId', 'name logo')
      .populate('categoryId', 'name');

    if (!car) {
      return res.status(404).json({
        success: false,
        message: 'Car not found'
      });
    }

    res.json({
      success: true,
      data: processCarData(car)
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Create car
// @route   POST /api/cars
// @access  Private/Admin
const createCar = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array().map(error => ({
          field: error.path || error.param,
          message: error.msg,
          value: error.value
        }))
      });
    }

    let mainImageUrl = '';
    let imagePublicId = '';
    let galleryUrls = [];
    let galleryPublicIds = [];

    // Handle main image - required for new cars with enhanced validation
    if (req.files && req.files.mainImage && req.files.mainImage[0]) {
      try {
        const result = await uploadImage(req.files.mainImage[0], 'cars');
        mainImageUrl = result.secure_url;
        imagePublicId = result.public_id;
      } catch (uploadError) {
        return res.status(400).json({
          success: false,
          message: 'Failed to upload main image',
          error: uploadError.message,
          errors: [{
            field: 'mainImage',
            message: 'Image upload failed - please try again with a valid image file',
            value: req.files.mainImage[0].originalname
          }]
        });
      }
    } else if (!req.body.mainImage || !req.body.mainImage.trim()) {
      // If no file uploaded and no existing mainImage URL provided
      return res.status(400).json({
        success: false,
        message: 'Main image is required for car creation',
        errors: [{
          field: 'mainImage',
          message: 'Main image is required - either upload a file or provide a valid image URL',
          value: req.body.mainImage || null
        }]
      });
    } else {
      // Validate and use provided mainImage URL
      try {
        new URL(req.body.mainImage.trim());
        mainImageUrl = req.body.mainImage.trim();
      } catch (urlError) {
        return res.status(400).json({
          success: false,
          message: 'Invalid main image URL format',
          errors: [{
            field: 'mainImage',
            message: 'Main image URL must be a valid HTTP/HTTPS URL',
            value: req.body.mainImage
          }]
        });
      }
    }

    // Handle gallery images
    if (req.files && req.files.gallery) {
      try {
        for (const file of req.files.gallery) {
          const result = await uploadImage(file, 'cars');
          galleryUrls.push(result.secure_url);
          galleryPublicIds.push(result.public_id);
        }
      } catch (uploadError) {
        return res.status(400).json({
          success: false,
          message: 'Failed to upload gallery images',
          error: uploadError.message
        });
      }
    }

    // Prepare car data with proper defaults
    const carData = {
      name: req.body.name.trim(),
      brandId: req.body.brandId,
      categoryId: req.body.categoryId,
      price: parseFloat(req.body.price),
      year: parseInt(req.body.year),
      description: req.body.description ? req.body.description.trim() : '',
      specifications: {
        engine: req.body.specifications?.engine || req.body.engine || '',
        transmission: req.body.specifications?.transmission || req.body.transmission || 'Manual',
        fuelType: req.body.specifications?.fuelType || req.body.fuelType || '',
        horsepower: req.body.specifications?.horsepower ? parseInt(req.body.specifications.horsepower) : (req.body.horsepower ? parseInt(req.body.horsepower) : 0),
        torque: req.body.specifications?.torque ? parseInt(req.body.specifications.torque) : (req.body.torque ? parseInt(req.body.torque) : 0),
        mileage: req.body.specifications?.mileage ? parseFloat(req.body.specifications.mileage) : (req.body.mileage ? parseFloat(req.body.mileage) : 0),
        seats: req.body.specifications?.seats ? parseInt(req.body.specifications.seats) : (req.body.seats ? parseInt(req.body.seats) : 4),
        colorOptions: req.body.specifications?.colorOptions || req.body.colorOptions || []
      },
      features: Array.isArray(req.body.features) ? req.body.features.filter(f => f && f.trim()) : [],
      mainImage: mainImageUrl,
      imagePublicId,
      gallery: galleryUrls,
      galleryPublicIds,
      featured: req.body.featured === true || req.body.featured === 'true'
    };

    const car = await Car.create(carData);

    // Populate the created car with brand and category info
    const populatedCar = await Car.findById(car._id)
      .populate('brandId', 'name logo')
      .populate('categoryId', 'name');

    // Emit real-time update for all clients
    try { const io = req.app.get('io'); if (io) io.emit('carsUpdated'); } catch (e) { }

    res.status(201).json({
      success: true,
      message: 'Car created successfully',
      data: processCarData(populatedCar)
    });
  } catch (error) {
    // Handle mongoose validation errors
    if (error.name === 'ValidationError') {
      const validationErrors = Object.values(error.errors).map(err => ({
        field: err.path,
        message: err.message,
        value: err.value
      }));
      
      return res.status(400).json({
        success: false,
        message: 'Car validation failed',
        errors: validationErrors
      });
    }
    
    next(error);
  }
};

// @desc    Update car
// @route   PUT /api/cars/:id
// @access  Private/Admin
const updateCar = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array().map(error => ({
          field: error.path || error.param,
          message: error.msg,
          value: error.value
        }))
      });
    }

    let car = await Car.findById(req.params.id);

    if (!car) {
      return res.status(404).json({
        success: false,
        message: 'Car not found'
      });
    }

    // Prepare update data
    const updateData = { ...req.body };

    // Handle image updates
    if (req.files) {
      // Handle main image update
      if (req.files.mainImage && req.files.mainImage[0]) {
        try {
          // Delete old image
          if (car.imagePublicId) {
            await deleteImage(car.imagePublicId);
          }
          
          // Upload new image
          const result = await uploadImage(req.files.mainImage[0], 'cars');
          updateData.mainImage = result.secure_url;
          updateData.imagePublicId = result.public_id;
        } catch (uploadError) {
          return res.status(400).json({
            success: false,
            message: 'Failed to upload main image',
            error: uploadError.message
          });
        }
      }

      // Handle gallery images update
      if (req.files.gallery) {
        try {
          // Delete old gallery images from Cloudinary
          if (car.galleryPublicIds && car.galleryPublicIds.length > 0) {
            for (const publicId of car.galleryPublicIds) {
              await deleteImage(publicId);
            }
          }
          
          // Upload new gallery images
          let galleryUrls = [];
          let galleryPublicIds = [];
          for (const file of req.files.gallery) {
            const result = await uploadImage(file, 'cars');
            galleryUrls.push(result.secure_url);
            galleryPublicIds.push(result.public_id);
          }
          updateData.gallery = galleryUrls;
          updateData.galleryPublicIds = galleryPublicIds;
        } catch (uploadError) {
          return res.status(400).json({
            success: false,
            message: 'Failed to upload gallery images',
            error: uploadError.message
          });
        }
      }
    }

    // Handle specifications properly
    if (updateData.specifications || updateData.engine || updateData.transmission || updateData.horsepower || updateData.seats) {
      updateData.specifications = {
        ...car.specifications,
        ...(updateData.specifications || {}),
        engine: updateData.specifications?.engine || updateData.engine || car.specifications?.engine || '',
        transmission: updateData.specifications?.transmission || updateData.transmission || car.specifications?.transmission || 'Manual',
        fuelType: updateData.specifications?.fuelType || updateData.fuelType || car.specifications?.fuelType || '',
        horsepower: updateData.specifications?.horsepower ? parseInt(updateData.specifications.horsepower) : 
                   (updateData.horsepower ? parseInt(updateData.horsepower) : car.specifications?.horsepower || 0),
        torque: updateData.specifications?.torque ? parseInt(updateData.specifications.torque) : 
               (updateData.torque ? parseInt(updateData.torque) : car.specifications?.torque || 0),
        mileage: updateData.specifications?.mileage ? parseFloat(updateData.specifications.mileage) : 
                (updateData.mileage ? parseFloat(updateData.mileage) : car.specifications?.mileage || 0),
        seats: updateData.specifications?.seats ? parseInt(updateData.specifications.seats) : 
              (updateData.seats ? parseInt(updateData.seats) : car.specifications?.seats || 4),
        colorOptions: updateData.specifications?.colorOptions || updateData.colorOptions || car.specifications?.colorOptions || []
      };
    }

    // Handle features
    if (updateData.features && Array.isArray(updateData.features)) {
      updateData.features = updateData.features.filter(f => f && f.trim());
    }

    // Handle numeric fields
    if (updateData.price) updateData.price = parseFloat(updateData.price);
    if (updateData.year) updateData.year = parseInt(updateData.year);
    if (updateData.featured !== undefined) updateData.featured = updateData.featured === true || updateData.featured === 'true';

    car = await Car.findByIdAndUpdate(req.params.id, updateData, {
      new: true,
      runValidators: true
    }).populate('brandId', 'name logo')
     .populate('categoryId', 'name');

    // Emit real-time update for all clients
    try { const io = req.app.get('io'); if (io) io.emit('carsUpdated'); } catch (e) { }

    res.json({
      success: true,
      message: 'Car updated successfully',
      data: processCarData(car)
    });
  } catch (error) {
    // Handle mongoose validation errors
    if (error.name === 'ValidationError') {
      const validationErrors = Object.values(error.errors).map(err => ({
        field: err.path,
        message: err.message,
        value: err.value
      }));
      
      return res.status(400).json({
        success: false,
        message: 'Car validation failed',
        errors: validationErrors
      });
    }
    
    next(error);
  }
};

// @desc    Delete car
// @route   DELETE /api/cars/:id
// @access  Private/Admin
const deleteCar = async (req, res, next) => {
  try {
    const car = await Car.findById(req.params.id);

    if (!car) {
      return res.status(404).json({
        success: false,
        message: 'Car not found'
      });
    }

    // Delete main image from cloudinary
    if (car.imagePublicId) {
      await deleteImage(car.imagePublicId);
    }

    // Delete all gallery images from cloudinary
    if (car.galleryPublicIds && car.galleryPublicIds.length > 0) {
      for (const publicId of car.galleryPublicIds) {
        try {
          await deleteImage(publicId);
        } catch (error) {
          console.error(`Failed to delete gallery image ${publicId}:`, error.message);
          // Continue deleting other images even if one fails
        }
      }
    }

    await Car.findByIdAndDelete(req.params.id);

    // Emit real-time update for all clients
    try { const io = req.app.get('io'); if (io) io.emit('carsUpdated'); } catch (e) { }

    res.json({
      success: true,
      message: 'Car deleted successfully'
    });
  } catch (error) {
    next(error);
  }
};

// Enhanced validation rules for car creation/update
const carValidation = [
  // Required fields validation - Enhanced
  body('name')
    .trim()
    .notEmpty()
    .withMessage('Car name is required')
    .isLength({ min: 2, max: 100 })
    .withMessage('Name must be between 2-100 characters')
    .matches(/^[a-zA-Z0-9\s\-\.]+$/)
    .withMessage('Name can only contain letters, numbers, spaces, hyphens, and periods'),
  
  body('brandId')
    .notEmpty()
    .withMessage('Brand ID is required')
    .isMongoId()
    .withMessage('Valid brand ID is required'),
  
  body('categoryId')
    .notEmpty()
    .withMessage('Category ID is required')
    .isMongoId()
    .withMessage('Valid category ID is required'),
  
  body('price')
    .notEmpty()
    .withMessage('Price is required')
    .isNumeric()
    .withMessage('Price must be a number')
    .isFloat({ min: 1, max: 10000000 })
    .withMessage('Price must be between $1 and $10,000,000'),
  
  body('year')
    .notEmpty()
    .withMessage('Year is required')
    .isInt({ min: 1900, max: new Date().getFullYear() + 2 })
    .withMessage(`Year must be between 1900 and ${new Date().getFullYear() + 2}`),

  body('description')
    .optional()
    .trim()
    .isLength({ max: 1000 })
    .withMessage('Description cannot exceed 1000 characters'),

  // Main image validation - Enhanced to check both file upload and URL
  body('mainImage')
    .if((value, { req }) => !req.files || !req.files.mainImage || req.files.mainImage.length === 0)
    .notEmpty()
    .withMessage('Main image is required (either upload a file or provide a valid image URL)')
    .if((value, { req }) => !req.files || !req.files.mainImage || req.files.mainImage.length === 0)
    .isURL({ protocols: ['http', 'https'], require_protocol: true })
    .withMessage('Main image must be a valid URL when not uploading a file'),

  // Enhanced specifications validation with better defaults
  body('specifications.horsepower')
    .optional()
    .isNumeric()
    .isInt({ min: 1 })
    .withMessage('Horsepower must be a positive number'),
  
  body('specifications.transmission')
    .optional()
    .trim()
    .isLength({ min: 2, max: 50 })
    .withMessage('Transmission type must be between 2 and 50 characters'),
  
  body('specifications.seats')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Seats must be a positive number'),

  body('specifications.engine')
    .optional()
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage('Engine description must be between 1-100 characters'),

  body('specifications.fuelType')
    .optional()
    .trim()
    .isLength({ min: 2, max: 50 })
    .withMessage('Fuel type must be between 2 and 50 characters'),

  body('specifications.torque')
    .optional()
    .isNumeric()
    .isInt({ min: 1 })
    .withMessage('Torque must be a positive number'),

  body('specifications.mileage')
    .optional()
    .isNumeric()
    .isFloat({ min: 0 })
    .withMessage('Mileage must be a positive number'),

  body('specifications.colorOptions')
    .optional()
    .isArray()
    .withMessage('Color options must be an array'),

  body('specifications.colorOptions.*')
    .optional()
    .trim()
    .isLength({ min: 2, max: 30 })
    .withMessage('Each color name must be between 2-30 characters'),

  // Enhanced features validation
  body('features')
    .optional()
    .isArray()
    .withMessage('Features must be an array'),

  body('features.*')
    .optional()
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage('Each feature must be between 2-100 characters'),

  // Featured flag validation
  body('featured')
    .optional()
    .isBoolean()
    .withMessage('Featured must be a boolean value'),

  // Gallery validation
  body('gallery')
    .optional()
    .isArray()
    .withMessage('Gallery must be an array'),

  body('gallery.*')
    .optional()
    .isURL({ protocols: ['http', 'https'], require_protocol: true })
    .withMessage('Each gallery image must be a valid URL')
];

// Stricter admin validation for car creation - requires all essential fields
const adminCarValidation = [
  // Stricter required fields validation for admin
  body('name')
    .trim()
    .notEmpty()
    .withMessage('Car name is required')
    .isLength({ min: 2, max: 100 })
    .withMessage('Name must be between 2-100 characters')
    .matches(/^[a-zA-Z0-9\s\-\.]+$/)
    .withMessage('Name can only contain letters, numbers, spaces, hyphens, and periods'),
  
  body('brandId')
    .notEmpty()
    .withMessage('Brand ID is required')
    .isMongoId()
    .withMessage('Valid brand ID is required')
    .custom(async (value) => {
      const Brand = require('../models/Brand');
      const brand = await Brand.findById(value);
      if (!brand) {
        throw new Error('Brand does not exist');
      }
      return true;
    }),
  
  body('categoryId')
    .notEmpty()
    .withMessage('Category ID is required')
    .isMongoId()
    .withMessage('Valid category ID is required')
    .custom(async (value) => {
      const Category = require('../models/Category');
      const category = await Category.findById(value);
      if (!category) {
        throw new Error('Category does not exist');
      }
      return true;
    }),
  
  body('price')
    .notEmpty()
    .withMessage('Price is required')
    .isNumeric()
    .withMessage('Price must be a number')
    .isFloat({ min: 1, max: 10000000 })
    .withMessage('Price must be between $1 and $10,000,000'),
  
  body('year')
    .notEmpty()
    .withMessage('Year is required')
    .isInt({ min: 1900, max: new Date().getFullYear() + 2 })
    .withMessage(`Year must be between 1900 and ${new Date().getFullYear() + 2}`),

  body('description')
    .optional()
    .trim()
    .isLength({ max: 1000 })
    .withMessage('Description cannot exceed 1000 characters'),

  // Strict main image validation - MUST have either file upload or valid URL
  body('mainImage')
    .if((value, { req }) => !req.files || !req.files.mainImage || req.files.mainImage.length === 0)
    .notEmpty()
    .withMessage('Main image is required - either upload a file or provide a valid image URL')
    .if((value, { req }) => !req.files || !req.files.mainImage || req.files.mainImage.length === 0)
    .isURL({ protocols: ['http', 'https'], require_protocol: true })
    .withMessage('Main image must be a valid URL when not uploading a file'),

  // Enhanced specifications validation with stricter requirements
  body('specifications.transmission')
    .optional()
    .trim()
    .isLength({ min: 2, max: 50 })
    .withMessage('Transmission type must be between 2 and 50 characters'),
    
  body('specifications.fuelType')
    .optional()
    .trim()
    .isLength({ min: 2, max: 50 })
    .withMessage('Fuel type must be between 2 and 50 characters'),
  
  body('specifications.seats')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Seats must be a positive number'),

  body('specifications.engine')
    .optional()
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage('Engine description must be between 1-100 characters'),


  body('specifications.horsepower')
    .optional()
    .isNumeric()
    .isInt({ min: 1 })
    .withMessage('Horsepower must be a positive number'),

  body('specifications.torque')
    .optional()
    .isNumeric()
    .isInt({ min: 1 })
    .withMessage('Torque must be a positive number'),

  body('specifications.mileage')
    .optional()
    .isNumeric()
    .isFloat({ min: 0 })
    .withMessage('Mileage must be a positive number'),

  body('specifications.colorOptions')
    .optional()
    .isArray()
    .withMessage('Color options must be an array'),

  body('specifications.colorOptions.*')
    .optional()
    .trim()
    .isLength({ min: 2, max: 30 })
    .withMessage('Each color name must be between 2-30 characters'),

  // Enhanced features validation
  body('features')
    .optional()
    .isArray()
    .withMessage('Features must be an array'),

  body('features.*')
    .optional()
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage('Each feature must be between 2-100 characters'),

  // Featured flag validation
  body('featured')
    .optional()
    .isBoolean()
    .withMessage('Featured must be a boolean value'),

  // Gallery validation
  body('gallery')
    .optional()
    .isArray()
    .withMessage('Gallery must be an array'),

  body('gallery.*')
    .optional()
    .isURL({ protocols: ['http', 'https'], require_protocol: true })
    .withMessage('Each gallery image must be a valid URL')
];

module.exports = {
  getCars,
  getFeaturedCars,
  getCar,
  createCar,
  updateCar,
  deleteCar,
  carValidation,
  adminCarValidation
};
