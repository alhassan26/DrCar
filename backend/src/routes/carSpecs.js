const express = require('express');
const {
  getCarSpecifications,
  addTransmissionType,
  addFuelType,
  removeTransmissionType,
  removeFuelType
} = require('../controllers/carSpecsController');
const { protect, admin } = require('../middlewares/authMiddleware');
const { cacheMiddleware, invalidateCache } = require('../middleware/cacheMiddleware');

const router = express.Router();

// Cache invalidation wrapper for write operations
const invalidateSpecsCache = async (req, res, next) => {
  const originalJson = res.json;
  res.json = function(data) {
    // Invalidate relevant cache patterns after successful operations
    setImmediate(async () => {
      try {
        await invalidateCache([
          'cache:car-specs*',
          'cache:specifications*'
        ]);
      } catch (error) {
        console.warn('Cache invalidation failed:', error);
      }
    });
    return originalJson.call(this, data);
  };
  next();
};

// Public route to get all car specifications
router.get('/', cacheMiddleware({ ttl: 1800, prefix: 'car-specs' }), getCarSpecifications);

// Admin routes to add new transmission and fuel types
router.post('/transmission-types', protect, admin, invalidateSpecsCache, addTransmissionType);
router.post('/fuel-types', protect, admin, invalidateSpecsCache, addFuelType);

// Admin routes to remove transmission and fuel types
router.delete('/transmission-types/:type', protect, admin, invalidateSpecsCache, removeTransmissionType);
router.delete('/fuel-types/:type', protect, admin, invalidateSpecsCache, removeFuelType);

module.exports = router;
