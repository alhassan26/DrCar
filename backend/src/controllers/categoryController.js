const Category = require('../models/Category');
const { uploadImage, deleteImage } = require('../config/cloudinary');
const { body, validationResult } = require('express-validator');

// @desc    Get all categories
// @route   GET /api/categories
// @access  Public
const getCategories = async (req, res, next) => {
  try {
    const categories = await Category.find({ isActive: true }).sort({ name: 1 });

    // Prevent intermediary caches from serving stale lists
    res.set('Cache-Control', 'no-store');
    res.json({
      success: true,
      count: categories.length,
      data: categories
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get single category
// @route   GET /api/categories/:id
// @access  Public
const getCategory = async (req, res, next) => {
  try {
    const category = await Category.findById(req.params.id);

    if (!category) {
      return res.status(404).json({
        success: false,
        message: 'Category not found'
      });
    }

    res.json({
      success: true,
      data: category
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Create category
// @route   POST /api/categories
// @access  Private/Admin
const createCategory = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    let imageUrl = '';
    let imagePublicId = '';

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
        const result = await uploadImage(req.file, 'categories');
        imageUrl = result.secure_url;
        imagePublicId = result.public_id;
        
        console.log('Cloudinary upload result:', {
          url: imageUrl,
          publicId: imagePublicId
        });
      } catch (uploadError) {
        console.error('Cloudinary upload error:', uploadError);
        throw uploadError;
      }
    }

    const category = await Category.create({
      ...req.body,
      image: imageUrl,
      imagePublicId
    });

    console.log('Created category:', {
      id: category._id,
      name: category.name,
      image: category.image
    });

    // Emit real-time update for all clients
    try { const io = req.app.get('io'); if (io) io.emit('categoriesUpdated'); } catch (e) { }

    res.status(201).json({
      success: true,
      message: 'Category created successfully',
      data: category
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update category
// @route   PUT /api/categories/:id
// @access  Private/Admin
const updateCategory = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    let category = await Category.findById(req.params.id);

    if (!category) {
      return res.status(404).json({
        success: false,
        message: 'Category not found'
      });
    }

    // Handle image update
    if (req.file) {
      // Delete old image
      if (category.imagePublicId) {
        await deleteImage(category.imagePublicId);
      }
      
      // Upload new image
      const result = await uploadImage(req.file, 'categories');
      req.body.image = result.secure_url;
      req.body.imagePublicId = result.public_id;
    }

    category = await Category.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true
    });

    // Emit real-time update for all clients
    try { const io = req.app.get('io'); if (io) io.emit('categoriesUpdated'); } catch (e) { }

    res.json({
      success: true,
      message: 'Category updated successfully',
      data: category
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete category
// @route   DELETE /api/categories/:id
// @access  Private/Admin
const deleteCategory = async (req, res, next) => {
  try {
    const category = await Category.findById(req.params.id);

    if (!category) {
      return res.status(404).json({
        success: false,
        message: 'Category not found'
      });
    }

    // Delete image from cloudinary
    if (category.imagePublicId) {
      await deleteImage(category.imagePublicId);
    }

    await Category.findByIdAndDelete(req.params.id);

    // Emit real-time update for all clients
    try { const io = req.app.get('io'); if (io) io.emit('categoriesUpdated'); } catch (e) { }

    res.json({
      success: true,
      message: 'Category deleted successfully'
    });
  } catch (error) {
    next(error);
  }
};

// Validation rules
const categoryValidation = [
  body('name').trim().isLength({ min: 2, max: 50 }).withMessage('Name must be between 2-50 characters')
];

module.exports = {
  getCategories,
  getCategory,
  createCategory,
  updateCategory,
  deleteCategory,
  categoryValidation
};
