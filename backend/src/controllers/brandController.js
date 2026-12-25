const Brand = require('../models/Brand');
const { uploadImage, deleteImage } = require('../config/cloudinary');
const { body, validationResult } = require('express-validator');

// @desc    Get all brands
// @route   GET /api/brands
// @access  Public
const getBrands = async (req, res, next) => {
  try {
    const brands = await Brand.find({ isActive: true }).sort({ name: 1 });

    // Prevent intermediary caches from serving stale lists
    res.set('Cache-Control', 'no-store');
    res.json({
      success: true,
      count: brands.length,
      data: brands
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get single brand
// @route   GET /api/brands/:id
// @access  Public
const getBrand = async (req, res, next) => {
  try {
    const brand = await Brand.findById(req.params.id);

    if (!brand) {
      return res.status(404).json({
        success: false,
        message: 'Brand not found'
      });
    }

    res.json({
      success: true,
      data: brand
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Create brand
// @route   POST /api/brands
// @access  Private/Admin
const createBrand = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    let logoUrl = '';
    let logoPublicId = '';

    console.log('File received:', req.file ? 'Yes' : 'No');
    console.log('Request body:', req.body);
    if (req.file) {
      console.log('File details:', {
        filename: req.file.filename,
        mimetype: req.file.mimetype,
        size: req.file.size,
        path: req.file.path
      });
      
      try {
        const result = await uploadImage(req.file, 'brands');
        logoUrl = result.secure_url;
        logoPublicId = result.public_id;
        
        console.log('Cloudinary upload result:', {
          url: logoUrl,
          publicId: logoPublicId
        });
      } catch (uploadError) {
        console.error('Cloudinary upload error:', uploadError);
        throw uploadError;
      }
    }

    const brand = await Brand.create({
      ...req.body,
      logo: logoUrl,
      logoPublicId
    });

    console.log('Created brand:', {
      id: brand._id,
      name: brand.name,
      logo: brand.logo
    });

    // Emit real-time update for all clients
    try { const io = req.app.get('io'); if (io) io.emit('brandsUpdated'); } catch (e) { }

    res.status(201).json({
      success: true,
      message: 'Brand created successfully',
      data: brand
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update brand
// @route   PUT /api/brands/:id
// @access  Private/Admin
const updateBrand = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    let brand = await Brand.findById(req.params.id);

    if (!brand) {
      return res.status(404).json({
        success: false,
        message: 'Brand not found'
      });
    }

    // Handle logo update
    console.log('Update - File received:', req.file ? 'Yes' : 'No');
    if (req.file) {
      console.log('Update - File details:', {
        filename: req.file.filename,
        mimetype: req.file.mimetype,
        size: req.file.size,
        path: req.file.path
      });
      
      // Delete old logo
      if (brand.logoPublicId) {
        await deleteImage(brand.logoPublicId);
      }
      
      try {
        // Upload new logo
        const result = await uploadImage(req.file, 'brands');
        req.body.logo = result.secure_url;
        req.body.logoPublicId = result.public_id;
        
        console.log('Update - Cloudinary upload result:', {
          url: req.body.logo,
          publicId: req.body.logoPublicId
        });
      } catch (uploadError) {
        console.error('Update - Cloudinary upload error:', uploadError);
        throw uploadError;
      }
    }

    brand = await Brand.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true
    });

    console.log('Updated brand in database:', {
      id: brand._id,
      name: brand.name,
      logo: brand.logo
    });

    // Emit real-time update for all clients
    try { const io = req.app.get('io'); if (io) io.emit('brandsUpdated'); } catch (e) { }

    res.json({
      success: true,
      message: 'Brand updated successfully',
      data: brand
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete brand
// @route   DELETE /api/brands/:id
// @access  Private/Admin
const deleteBrand = async (req, res, next) => {
  try {
    const brand = await Brand.findById(req.params.id);

    if (!brand) {
      return res.status(404).json({
        success: false,
        message: 'Brand not found'
      });
    }

    // Delete logo from cloudinary
    if (brand.logoPublicId) {
      await deleteImage(brand.logoPublicId);
    }

    await Brand.findByIdAndDelete(req.params.id);

    // Emit real-time update for all clients
    try { const io = req.app.get('io'); if (io) io.emit('brandsUpdated'); } catch (e) { }

    res.json({
      success: true,
      message: 'Brand deleted successfully'
    });
  } catch (error) {
    next(error);
  }
};

// Validation rules
const brandValidation = [
  body('name').trim().isLength({ min: 2, max: 50 }).withMessage('Name must be between 2-50 characters')
];

module.exports = {
  getBrands,
  getBrand,
  createBrand,
  updateBrand,
  deleteBrand,
  brandValidation
};
