const express = require('express');
const multer = require('multer');
const {
  getBrands,
  getBrand,
  createBrand,
  updateBrand,
  deleteBrand,
  brandValidation
} = require('../controllers/brandController');
const { protect, admin } = require('../middlewares/authMiddleware');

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

router.route('/')
  .get(getBrands)
  .post(protect, admin, upload.single('logo'), brandValidation, createBrand);

router.route('/:id')
  .get(getBrand)
  .put(protect, admin, upload.single('logo'), brandValidation, updateBrand)
  .delete(protect, admin, deleteBrand);

module.exports = router;
