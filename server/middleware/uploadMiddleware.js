const cloudinary = require('cloudinary').v2;
const { CloudinaryStorage } = require('multer-storage-cloudinary');
const multer = require('multer');
const dotenv = require('dotenv');

dotenv.config(); // Nạp file .env

// Cấu hình Cloudinary
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

// Cấu hình nơi lưu trữ (storage)
const storage = new CloudinaryStorage({
  cloudinary: cloudinary,
  params: {
    folder: 'shop-thoi-trang', 
    // --- THÊM 'avif' VÀO DANH SÁCH NÀY ---
    allowed_formats: ['jpg', 'png', 'jpeg', 'webp', 'avif'], 
    // -------------------------------------
    transformation: [{ width: 800, height: 800, crop: 'limit' }] 
  },
});

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif']);
const ALLOWED_EXTENSIONS = /\.(jpe?g|png|webp|avif)$/i;

// Khởi tạo multer
const upload = multer({ 
  storage: storage,
  fileFilter: (req, file, cb) => {
    // Chặn file không phải ảnh trước khi gửi lên Cloudinary.
    if (ALLOWED_MIME_TYPES.has(file.mimetype) && ALLOWED_EXTENSIONS.test(file.originalname || '')) {
      cb(null, true);
    } else {
      cb(new Error('File không hợp lệ! Chỉ chấp nhận ảnh JPG, PNG, WEBP hoặc AVIF.'), false);
    }
  },
  limits: { fileSize: 10 * 1024 * 1024, files: 20 }
});

// Xóa ảnh đã upload lên Cloudinary khi request bị từ chối ở controller.
const deleteUploadedFiles = async (files) => {
  if (!files) return;
  const list = Array.isArray(files) ? files : Object.values(files).flat();
  await Promise.all(list.map(async (file) => {
    const publicId = file?.filename;
    if (!publicId) return;
    try {
      await cloudinary.uploader.destroy(publicId);
    } catch (error) {
      console.error('Không thể xóa ảnh đã upload:', error.message);
    }
  }));
};

upload.deleteUploadedFiles = deleteUploadedFiles;

module.exports = upload;