const CarSpecifications = require('../models/CarSpecifications');

// @desc    Get all car specifications (transmission & fuel types)
// @route   GET /api/car-specs
// @access  Public
const getCarSpecifications = async (req, res) => {
  try {
    const specs = await CarSpecifications.getAllSpecs();
    
    res.json({
      success: true,
      data: specs
    });
  } catch (error) {
    console.error('Error fetching car specifications:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching car specifications'
    });
  }
};

// @desc    Add new transmission type
// @route   POST /api/car-specs/transmission-types
// @access  Private/Admin
const addTransmissionType = async (req, res) => {
  try {
    const { type } = req.body;
    
    if (!type || typeof type !== 'string' || !type.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Transmission type is required and must be a valid string'
      });
    }
    
    const trimmedType = type.trim();
    
    // Validate length
    if (trimmedType.length < 2 || trimmedType.length > 50) {
      return res.status(400).json({
        success: false,
        message: 'Transmission type must be between 2 and 50 characters'
      });
    }
    
    const wasAdded = await CarSpecifications.addTransmissionType(trimmedType);
    
    if (!wasAdded) {
      return res.status(400).json({
        success: false,
        message: 'Transmission type already exists'
      });
    }
    
    // Get updated specs to return
    const updatedSpecs = await CarSpecifications.getAllSpecs();
    
    res.status(201).json({
      success: true,
      message: 'Transmission type added successfully',
      data: updatedSpecs
    });
  } catch (error) {
    console.error('Error adding transmission type:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while adding transmission type'
    });
  }
};

// @desc    Add new fuel type
// @route   POST /api/car-specs/fuel-types
// @access  Private/Admin
const addFuelType = async (req, res) => {
  try {
    const { type } = req.body;
    
    if (!type || typeof type !== 'string' || !type.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Fuel type is required and must be a valid string'
      });
    }
    
    const trimmedType = type.trim();
    
    // Validate length
    if (trimmedType.length < 2 || trimmedType.length > 50) {
      return res.status(400).json({
        success: false,
        message: 'Fuel type must be between 2 and 50 characters'
      });
    }
    
    const wasAdded = await CarSpecifications.addFuelType(trimmedType);
    
    if (!wasAdded) {
      return res.status(400).json({
        success: false,
        message: 'Fuel type already exists'
      });
    }
    
    // Get updated specs to return
    const updatedSpecs = await CarSpecifications.getAllSpecs();
    
    res.status(201).json({
      success: true,
      message: 'Fuel type added successfully',
      data: updatedSpecs
    });
  } catch (error) {
    console.error('Error adding fuel type:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while adding fuel type'
    });
  }
};

// @desc    Remove transmission type
// @route   DELETE /api/car-specs/transmission-types/:type
// @access  Private/Admin
const removeTransmissionType = async (req, res) => {
  try {
    const { type } = req.params;
    
    if (!type || typeof type !== 'string' || !type.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Transmission type is required'
      });
    }
    
    const trimmedType = decodeURIComponent(type.trim());
    
    const wasRemoved = await CarSpecifications.removeTransmissionType(trimmedType);
    
    if (!wasRemoved) {
      return res.status(404).json({
        success: false,
        message: 'Transmission type not found'
      });
    }
    
    // Get updated specs to return
    const updatedSpecs = await CarSpecifications.getAllSpecs();
    
    res.json({
      success: true,
      message: 'Transmission type removed successfully',
      data: updatedSpecs
    });
  } catch (error) {
    console.error('Error removing transmission type:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while removing transmission type'
    });
  }
};

// @desc    Remove fuel type
// @route   DELETE /api/car-specs/fuel-types/:type
// @access  Private/Admin
const removeFuelType = async (req, res) => {
  try {
    const { type } = req.params;
    
    if (!type || typeof type !== 'string' || !type.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Fuel type is required'
      });
    }
    
    const trimmedType = decodeURIComponent(type.trim());
    
    const wasRemoved = await CarSpecifications.removeFuelType(trimmedType);
    
    if (!wasRemoved) {
      return res.status(404).json({
        success: false,
        message: 'Fuel type not found'
      });
    }
    
    // Get updated specs to return
    const updatedSpecs = await CarSpecifications.getAllSpecs();
    
    res.json({
      success: true,
      message: 'Fuel type removed successfully',
      data: updatedSpecs
    });
  } catch (error) {
    console.error('Error removing fuel type:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while removing fuel type'
    });
  }
};

module.exports = {
  getCarSpecifications,
  addTransmissionType,
  addFuelType,
  removeTransmissionType,
  removeFuelType
};
