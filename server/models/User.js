const mongoose = require('mongoose');
const bcrypt = require('bcrypt'); // Import thư viện mã hóa

// Schema cho từng món hàng trong giỏ
const cartItemSchema = new mongoose.Schema({
  inventory: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Inventory', // Tham chiếu đến một biến thể (SKU, màu, size) cụ thể
    required: true,
  },
  quantity: {
    type: Number,
    required: true,
    min: [1, 'Số lượng phải lớn hơn 0'],
  },
  // Chúng ta cũng có thể lưu giá tại thời điểm thêm vào giỏ
  // priceAtTime: { type: Number, required: true }
});

const addressSchema = new mongoose.Schema({
  label: { type: String, trim: true, default: 'Địa chỉ' },
  fullName: { type: String, required: true, trim: true },
  phone: { type: String, required: true, trim: true },
  address: { type: String, required: true, trim: true },
  city: { type: String, required: true, trim: true },
  isDefault: { type: Boolean, default: false },
});

// Schema chính cho User
const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Tên không được để trống'],
      trim: true,
    },
    email: {
      type: String,
      required: [true, 'Email không được để trống'],
      unique: true, // Email phải là duy nhất để đăng nhập
      lowercase: true, // Tự động chuyển email về chữ thường
      trim: true,
    },
    password: {
      type: String,
      required: [function () { return !this.googleId; }, 'Mật khẩu không được để trống'],
      minlength: [6, 'Mật khẩu phải có ít nhất 6 ký tự'],
    },
    googleId: { type: String, default: undefined },
    deletedAt: { type: Date, default: null },
    role: {
      type: String,
      enum: ['user', 'admin'], // Vai trò chỉ có thể là 'user' hoặc 'admin'
      default: 'user', // Mặc định là 'user'
    },
    
    // --- THÊM TRƯỜNG MỚI NÀY ---
    // Dùng để Admin khóa tài khoản vi phạm
    isLocked: { 
      type: Boolean, 
      default: false 
    }, 
    // ---------------------------

    cart: [cartItemSchema], // Giỏ hàng là một mảng các sản phẩm
    addresses: [addressSchema], // Sổ địa chỉ giao hàng
    wishlist: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Product',
      },
    ],
    // Tài khoản cũ mặc định coi như đã xác thực; tài khoản mới đăng ký đặt false.
    emailVerified: { type: Boolean, default: true },
    emailVerificationToken: { type: String, select: false },
    emailVerificationExpires: { type: Date, select: false },
    resetPasswordToken: { type: String, select: false },
    resetPasswordExpires: { type: Date, select: false },
    passwordChangedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
  }
);

// --- MÃ HÓA MẬT KHẨU TRƯỚC KHI LƯU ---
userSchema.pre('save', async function (next) {
  // Chỉ mã hóa mật khẩu nếu nó được thay đổi (hoặc là user mới)
  if (!this.isModified('password')) {
    return next();
  }

  try {
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (error) {
    next(error);
  }
});

// --- PHƯƠNG THỨC SO SÁNH MẬT KHẨU ---
userSchema.methods.comparePassword = async function (enteredPassword) {
  if (!this.password) return false;
  return await bcrypt.compare(enteredPassword, this.password);
};

userSchema.index({ googleId: 1 }, { unique: true, sparse: true });
userSchema.index({ deletedAt: 1, role: 1, createdAt: -1 });
userSchema.index({ role: 1, isLocked: 1 });

const User = mongoose.model('User', userSchema);

module.exports = User;
