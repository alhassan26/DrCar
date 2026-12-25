const cloudinary = require('cloudinary').v2;

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  timeout: 60000, // 60 seconds timeout
  secure: true, // Force HTTPS
});

const uploadImage = async (file, folder = 'car-dealership', retries = 3) => {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      console.log(`Uploading to Cloudinary (attempt ${attempt}/${retries}):`, file.path);
      
      const result = await cloudinary.uploader.upload(file.path, {
        folder: folder,
        resource_type: 'auto',
        timeout: 120000, // 2 minutes timeout per upload
        transformation: [
          { height: 800, crop: 'fill' },
          { quality: 'auto' }
        ],
        // Add upload options for better reliability
        use_filename: true,
        unique_filename: true,
        overwrite: false,
        eager: [
          { width: 400, height: 300, crop: 'fill' }, // Thumbnail
        ],
        eager_async: true
      });
      
      console.log('Cloudinary success:', result.secure_url);
      return result;
      
    } catch (error) {
      console.error(`Cloudinary error (attempt ${attempt}/${retries}):`, {
        message: error.message,
        code: error.code,
        errno: error.errno
      });
      
      // Check if it's a connection error and we have retries left
      const isConnectionError = error.code === 'ECONNRESET' || 
                               error.code === 'ETIMEDOUT' || 
                               error.code === 'ENOTFOUND' ||
                               error.message?.includes('timeout') ||
                               error.message?.includes('connection');
      
      if (isConnectionError && attempt < retries) {
        console.log(`Retrying upload in ${attempt * 1000}ms...`);
        await new Promise(resolve => setTimeout(resolve, attempt * 1000)); // Exponential backoff
        continue;
      }
      
      // If it's the last attempt or not a connection error, throw
      throw new Error(`Image upload failed after ${attempt} attempts: ${error.message}`);
    }
  }
};

const deleteImage = async (publicId) => {
  try {
    const result = await cloudinary.uploader.destroy(publicId);
    return result;
  } catch (error) {
    throw new Error('Image deletion failed: ' + error.message);
  }
};

module.exports = { cloudinary, uploadImage, deleteImage };
