const express = require('express');
const multer = require('multer');
const {
  getAdminStats,
  getUsers,
  broadcastNotification,
  updateUserRole,
  getUserById,
  getAdminUsers
} = require('../controllers/adminController');
const {
  createCar,
  updateCar,
  deleteCar,
  adminCarValidation
} = require('../controllers/carController');
const { protect, admin } = require('../middlewares/authMiddleware');

const router = express.Router();

// All admin routes require authentication and admin role
router.use(protect);
router.use(admin);

// Configure multer for car image uploads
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

router.get('/stats', getAdminStats);
router.get('/users', getUsers);
router.get('/users/admins', getAdminUsers);
router.get('/users/:id', getUserById);
router.put('/users/:id/role', updateUserRole);
router.post('/notifications/broadcast', broadcastNotification);

// Admin car management routes with enhanced validation
router.post('/cars', 
  upload.fields([
    { name: 'mainImage', maxCount: 1 },
    { name: 'gallery', maxCount: 10 }
  ]), 
  adminCarValidation, 
  createCar
);

router.put('/cars/:id', 
  upload.fields([
    { name: 'mainImage', maxCount: 1 },
    { name: 'gallery', maxCount: 10 }
  ]), 
  adminCarValidation, 
  updateCar
);

router.delete('/cars/:id', deleteCar);

module.exports = router;
