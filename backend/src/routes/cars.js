const express = require('express');
const multer = require('multer');
const {
  getCars,
  getFeaturedCars,
  getCar,
  createCar,
  updateCar,
  deleteCar,
  carValidation
} = require('../controllers/carController');
const { protect, admin } = require('../middlewares/authMiddleware');
const { cacheMiddleware, invalidateCache } = require('../middleware/cacheMiddleware');

const router = express.Router();

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, 'uploads/');
  },
  filename: function (req, file, cb) {
    cb(null, Date.now() + '-' + Math.round(Math.random() * 1E9) + '.' + file.originalname.split('.').pop());
  }
});

const upload = multer({
  storage: storage,
  limits: {
    fileSize: 5 * 1024 * 1024 // 5MB limit
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'), false);
    }
  }
});

// Cache invalidation wrapper for write operations
const invalidateCarsCache = async (req, res, next) => {
  const originalJson = res.json;
  res.json = function(data) {
    // Invalidate relevant cache patterns after successful operations
    setImmediate(async () => {
      try {
        await invalidateCache([
          'cache:cars*',
          'cache:featured*',
          `cache:car:${req.params.id || '*'}`
        ]);
      } catch (error) {
        console.warn('Cache invalidation failed:', error);
      }
    });
    return originalJson.call(this, data);
  };
  next();
};

router.route('/')
  .get(cacheMiddleware({ ttl: 300, prefix: 'cars' }), getCars)
  .post(protect, admin, invalidateCarsCache, upload.fields([
    { name: 'mainImage', maxCount: 1 },
    { name: 'gallery', maxCount: 10 }
  ]), carValidation, createCar);

router.route('/featured')
  .get(cacheMiddleware({ ttl: 600, prefix: 'featured' }), getFeaturedCars);

router.route('/:id')
  .get(cacheMiddleware({ ttl: 900, prefix: 'car' }), getCar)
  .put(protect, admin, invalidateCarsCache, upload.fields([
    { name: 'mainImage', maxCount: 1 },
    { name: 'gallery', maxCount: 10 }
  ]), carValidation, updateCar)
  .delete(protect, admin, invalidateCarsCache, deleteCar);

module.exports = router;
