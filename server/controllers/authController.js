const User = require('../models/User');
const Product = require('../models/Product');
const Order = require('../models/Order');
const Review = require('../models/Review');
const ReturnRequest = require('../models/ReturnRequest');
const Notification = require('../models/Notification');
const StockAlert = require('../models/StockAlert');
const bcrypt = require('bcrypt');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const axios = require('axios'); // <-- Import axios để gọi Google
const { createToken, hashToken } = require('../utils/tokens');
const { enqueueMail, buildClientUrl } = require('../utils/mail');

const EMAIL_VERIFY_TTL = 24 * 60 * 60 * 1000;
const RESET_PASSWORD_TTL = 15 * 60 * 1000;

const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, {
    expiresIn: '30d',
  });
};

const exposeDevLinks = () =>
  process.env.EXPOSE_DEV_EMAIL_LINKS === 'true' && process.env.NODE_ENV !== 'production';

const toPublicUser = (user, token = generateToken(user._id)) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
  emailVerified: user.emailVerified !== false,
  isGoogleAccount: Boolean(user.googleId),
  token,
});

// --- HÀM PHỤ TRỢ ĐỂ KIỂM TRA CAPTCHA ---
const verifyCaptcha = async (token) => {
  if (!token) {
    console.log("❌ Lỗi: Không nhận được token từ Frontend");
    return false;
  }

  const secretKey = process.env.RECAPTCHA_SECRET_KEY;

  if (!secretKey) {
    console.log("❌ Lỗi: Server chưa đọc được RECAPTCHA_SECRET_KEY từ file .env");
    return false;
  }

  console.log("... Đang gửi yêu cầu xác thực tới Google...");

  const url = `https://www.google.com/recaptcha/api/siteverify?secret=${secretKey}&response=${token}`;

  try {
    const { data } = await axios.post(url, null, { timeout: 8000 });
    console.log("✅ Google phản hồi:", data);
    return data.success;
  } catch (error) {
    console.error("❌ Lỗi kết nối tới Google:", error.message);
    return false;
  }
};
// ---------------------------------------

const sendVerificationEmail = async (user, rawToken) => {
  const verifyUrl = buildClientUrl(`/verify-email?token=${rawToken}`);
  enqueueMail({
    to: user.email,
    subject: 'Xác thực email LEMON FASHION',
    text: `Xin chào ${user.name},\n\nVui lòng xác thực email bằng liên kết sau (hết hạn sau 24 giờ):\n${verifyUrl}`,
  });
  return verifyUrl;
};

const NEUTRAL_REGISTER_MESSAGE = 'Đăng ký thành công! Vui lòng kiểm tra email để xác thực tài khoản.';

const registerUser = async (req, res) => {
  try {
    const { name, email, password, captchaToken } = req.body;

    const isHuman = await verifyCaptcha(captchaToken);
    if (!isHuman) {
      return res.status(400).json({ message: 'Xác thực Robot thất bại!' });
    }

    const cleanName = String(name || '').trim();
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!cleanName || !cleanEmail || !password) {
      return res.status(400).json({ message: 'Vui lòng nhập đầy đủ họ tên, email và mật khẩu.' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ message: 'Mật khẩu phải có ít nhất 6 ký tự.' });
    }

    // Luôn trả cùng một thông báo dù email đã tồn tại hay chưa (chống dò tài khoản).
    let devVerifyUrl = null;
    const verificationToken = createToken();
    const existingUser = await User.findOne({ email: cleanEmail });
    if (existingUser?.emailVerified === false && !existingUser.deletedAt) {
      existingUser.emailVerificationToken = hashToken(verificationToken);
      existingUser.emailVerificationExpires = new Date(Date.now() + EMAIL_VERIFY_TTL);
      await existingUser.save();
      devVerifyUrl = await sendVerificationEmail(existingUser, verificationToken);
    } else if (!existingUser) {
      try {
        const user = await User.create({
          name: cleanName,
          email: cleanEmail,
          password,
          emailVerified: false,
          emailVerificationToken: hashToken(verificationToken),
          emailVerificationExpires: new Date(Date.now() + EMAIL_VERIFY_TTL),
        });
        devVerifyUrl = await sendVerificationEmail(user, verificationToken);
      } catch (error) {
        if (error?.code !== 11000) throw error;
      }
    }

    const payload = { message: NEUTRAL_REGISTER_MESSAGE };
    if (devVerifyUrl && exposeDevLinks()) payload.devVerifyUrl = devVerifyUrl;
    res.status(201).json(payload);
  } catch (error) {
    console.error('Lỗi đăng ký:', error.message);
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

const loginUser = async (req, res) => {
  try {
    const { email, password, captchaToken } = req.body;

    const isHuman = await verifyCaptcha(captchaToken);
    if (!isHuman) {
      return res.status(400).json({ message: 'Vui lòng xác thực bạn không phải là Robot!' });
    }

    const user = await User.findOne({ email: String(email || '').trim().toLowerCase() });
    if (user && !user.deletedAt && (await user.comparePassword(password))) {
      if (user.isLocked) {
        return res.status(403).json({ message: 'Tài khoản của bạn đã bị khóa. Vui lòng liên hệ Admin.' });
      }
      res.status(200).json(toPublicUser(user));
    } else {
      res.status(401).json({ message: 'Email hoặc mật khẩu sai' });
    }
  } catch (error) {
    console.error('Lỗi đăng nhập:', error.message);
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

const checkEmail = async (req, res) => {
  // Không tiết lộ email tồn tại hay chưa để tránh dò tài khoản.
  res.status(200).json({ exists: false });
};

const updateUserProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({ message: 'Không tìm thấy người dùng' });
    }

    const nextName = String(req.body.name ?? user.name).trim();
    if (!nextName) {
      return res.status(400).json({ message: 'Họ tên không được để trống.' });
    }
    if (req.body.password) {
      if (String(req.body.password).length < 6) {
        return res.status(400).json({ message: 'Mật khẩu phải có ít nhất 6 ký tự.' });
      }
      if (user.password) {
        const currentOk = req.body.currentPassword
          ? await user.comparePassword(String(req.body.currentPassword))
          : false;
        if (!currentOk) {
          return res.status(400).json({ message: 'Mật khẩu hiện tại không đúng.' });
        }
      }
      user.password = req.body.password; // Pre-save hook sẽ tự mã hóa
      user.passwordChangedAt = new Date();
    }
    user.name = nextName;

    const updatedUser = await user.save();
    res.json(toPublicUser(updatedUser));
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

const verifyEmail = async (req, res) => {
  try {
    const token = String(req.body.token || '').trim();
    if (!token) return res.status(400).json({ message: 'Thiếu mã xác thực.' });

    const user = await User.findOneAndUpdate(
      {
        emailVerificationToken: hashToken(token),
        emailVerificationExpires: { $gt: new Date() },
      },
      {
        $set: { emailVerified: true },
        $unset: { emailVerificationToken: 1, emailVerificationExpires: 1 },
      },
      { new: true }
    );
    if (!user) {
      return res.status(400).json({ message: 'Liên kết xác thực không hợp lệ hoặc đã hết hạn.' });
    }

    res.json({ message: 'Xác thực email thành công.' });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

const resendVerification = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: 'Không tìm thấy người dùng' });
    if (user.emailVerified !== false) {
      return res.status(400).json({ message: 'Email của bạn đã được xác thực.' });
    }

    const verificationToken = createToken();
    user.emailVerificationToken = hashToken(verificationToken);
    user.emailVerificationExpires = new Date(Date.now() + EMAIL_VERIFY_TTL);
    await user.save();

    const verifyUrl = await sendVerificationEmail(user, verificationToken);
    const payload = { message: 'Đã gửi lại email xác thực. Vui lòng kiểm tra hộp thư.' };
    if (exposeDevLinks()) payload.devVerifyUrl = verifyUrl;
    res.json(payload);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

const forgotPassword = async (req, res) => {
  const genericMessage = 'Nếu email tồn tại trong hệ thống, bạn sẽ nhận được hướng dẫn đặt lại mật khẩu.';
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const user = email ? await User.findOne({ email }) : null;
    let resetUrl;

    if (user) {
      const resetToken = createToken();
      user.resetPasswordToken = hashToken(resetToken);
      user.resetPasswordExpires = new Date(Date.now() + RESET_PASSWORD_TTL);
      await user.save();

      resetUrl = buildClientUrl(`/reset-password?token=${resetToken}`);
      enqueueMail({
        to: user.email,
        subject: 'Đặt lại mật khẩu LEMON FASHION',
        text: `Xin chào ${user.name},\n\nBạn đã yêu cầu đặt lại mật khẩu. Nhấn liên kết sau (hết hạn sau 15 phút):\n${resetUrl}\n\nNếu không phải bạn, hãy bỏ qua email này.`,
      });
    }

    const payload = { message: genericMessage };
    if (resetUrl && exposeDevLinks()) payload.devResetUrl = resetUrl;
    res.json(payload);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

const resetPassword = async (req, res) => {
  try {
    const token = String(req.body.token || '').trim();
    const password = String(req.body.password || '');
    if (!token) return res.status(400).json({ message: 'Thiếu mã đặt lại mật khẩu.' });
    if (password.length < 6) {
      return res.status(400).json({ message: 'Mật khẩu phải có ít nhất 6 ký tự.' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    // Dùng findOneAndUpdate nguyên tử theo token để 2 request đồng thời không reset được 2 lần.
    const user = await User.findOneAndUpdate(
      {
        resetPasswordToken: hashToken(token),
        resetPasswordExpires: { $gt: new Date() },
      },
      {
        $set: {
          password: hashedPassword,
          emailVerified: true,
          passwordChangedAt: new Date(),
        },
        $unset: { resetPasswordToken: 1, resetPasswordExpires: 1 },
      },
      { new: true }
    );
    if (!user) {
      return res.status(400).json({ message: 'Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.' });
    }

    res.json({ message: 'Đặt lại mật khẩu thành công. Vui lòng đăng nhập lại.' });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

const normalizeAddress = (body = {}) => ({
  label: String(body.label || '').trim().slice(0, 50) || 'Địa chỉ',
  fullName: String(body.fullName || '').trim(),
  phone: String(body.phone || '').trim(),
  address: String(body.address || '').trim(),
  city: String(body.city || '').trim(),
});

const validateAddress = (address) => {
  if (!address.fullName || !address.phone || !address.address || !address.city) {
    return 'Vui lòng nhập đầy đủ họ tên, số điện thoại, địa chỉ và tỉnh/thành.';
  }
  if (!/^[0-9+\s.-]{8,15}$/.test(address.phone)) {
    return 'Số điện thoại không hợp lệ.';
  }
  return null;
};

const getAddresses = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('addresses');
    if (!user) return res.status(404).json({ message: 'Không tìm thấy người dùng' });
    res.json(user.addresses);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

const addAddress = async (req, res) => {
  try {
    const addressData = normalizeAddress(req.body);
    const error = validateAddress(addressData);
    if (error) return res.status(400).json({ message: error });

    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: 'Không tìm thấy người dùng' });

    const isDefault = user.addresses.length === 0 || Boolean(req.body.isDefault);
    if (isDefault) user.addresses.forEach((item) => { item.isDefault = false; });
    user.addresses.push({ ...addressData, isDefault });
    await user.save();

    res.status(201).json(user.addresses);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

const updateAddress = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: 'Không tìm thấy người dùng' });

    const address = user.addresses.id(req.params.id);
    if (!address) return res.status(404).json({ message: 'Không tìm thấy địa chỉ' });

    const merged = normalizeAddress({
      label: req.body.label ?? address.label,
      fullName: req.body.fullName ?? address.fullName,
      phone: req.body.phone ?? address.phone,
      address: req.body.address ?? address.address,
      city: req.body.city ?? address.city,
    });
    const error = validateAddress(merged);
    if (error) return res.status(400).json({ message: error });

    if (req.body.isDefault === true) {
      user.addresses.forEach((item) => { item.isDefault = false; });
      address.isDefault = true;
    }
    address.set(merged);
    await user.save();

    res.json(user.addresses);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

const deleteAddress = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: 'Không tìm thấy người dùng' });

    const address = user.addresses.id(req.params.id);
    if (!address) return res.status(404).json({ message: 'Không tìm thấy địa chỉ' });

    address.deleteOne();
    if (user.addresses.length > 0 && !user.addresses.some((item) => item.isDefault)) {
      user.addresses[0].isDefault = true;
    }
    await user.save();

    res.json(user.addresses);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

const fetchPopulatedWishlist = async (userId) => {
  const user = await User.findById(userId).populate('wishlist');
  return (user?.wishlist || []).filter(Boolean);
};

const getWishlist = async (req, res) => {
  try {
    res.json(await fetchPopulatedWishlist(req.user._id));
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

const addToWishlist = async (req, res) => {
  try {
    const { productId } = req.params;
    if (!/^[0-9a-fA-F]{24}$/.test(productId)) {
      return res.status(400).json({ message: 'Sản phẩm không hợp lệ.' });
    }
    const product = await Product.findById(productId).select('_id');
    if (!product) return res.status(404).json({ message: 'Sản phẩm không tồn tại' });

    await User.findByIdAndUpdate(req.user._id, { $addToSet: { wishlist: productId } });
    res.json(await fetchPopulatedWishlist(req.user._id));
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

const removeFromWishlist = async (req, res) => {
  try {
    if (!/^[0-9a-fA-F]{24}$/.test(req.params.productId)) {
      return res.status(400).json({ message: 'Sản phẩm không hợp lệ.' });
    }
    await User.findByIdAndUpdate(req.user._id, { $pull: { wishlist: req.params.productId } });
    res.json(await fetchPopulatedWishlist(req.user._id));
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

const googleLogin = async (req, res) => {
  try {
    const credential = String(req.body.credential || '').trim();
    if (!credential) return res.status(400).json({ message: 'Thiếu mã xác thực Google.' });
    const clientId = process.env.GOOGLE_CLIENT_ID;
    if (!clientId) {
      return res.status(503).json({ message: 'Đăng nhập Google chưa được cấu hình.' });
    }

    let profile;
    try {
      const { data } = await axios.get('https://oauth2.googleapis.com/tokeninfo', {
        params: { id_token: credential },
        timeout: 8000,
      });
      profile = data;
    } catch (error) {
      return res.status(401).json({ message: 'Mã xác thực Google không hợp lệ hoặc đã hết hạn.' });
    }

    if (profile.aud !== clientId) {
      return res.status(401).json({ message: 'Mã xác thực Google không dành cho ứng dụng này.' });
    }
    if (String(profile.email_verified) !== 'true' || !profile.email || !profile.sub) {
      return res.status(400).json({ message: 'Tài khoản Google chưa xác thực email.' });
    }

    const email = String(profile.email).trim().toLowerCase();
    let user = await User.findOne({ googleId: profile.sub });
    if (!user) user = await User.findOne({ email });

    if (user) {
      if (user.isLocked || user.deletedAt) {
        return res.status(403).json({ message: 'Tài khoản của bạn đã bị khóa. Vui lòng liên hệ Admin.' });
      }
      if (!user.googleId) {
        user.googleId = profile.sub;
        if (user.emailVerified === false) user.emailVerified = true;
        await user.save();
      }
    } else {
      user = await User.create({
        name: String(profile.name || email.split('@')[0]).trim().slice(0, 80),
        email,
        password: crypto.randomBytes(32).toString('hex'),
        googleId: profile.sub,
        emailVerified: true,
      });
    }
    res.status(200).json(toPublicUser(user));
  } catch (error) {
    console.error('Lỗi đăng nhập Google:', error.message);
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

const exportMyData = async (req, res) => {
  try {
    const userId = req.user._id;
    const [account, orders, reviews, returnRequests, notifications] = await Promise.all([
      User.findById(userId)
        .select('name email role emailVerified addresses wishlist createdAt')
        .lean(),
      Order.find({ user: userId }).sort({ createdAt: -1 }).lean(),
      Review.find({ user: userId }).sort({ createdAt: -1 }).lean(),
      ReturnRequest.find({ user: userId }).sort({ createdAt: -1 }).lean(),
      Notification.find({ user: userId }).sort({ createdAt: -1 }).lean(),
    ]);
    if (!account) return res.status(404).json({ message: 'Không tìm thấy người dùng' });
    res.setHeader('Content-Disposition', 'attachment; filename="lemon-fashion-data.json"');
    res.json({
      exportedAt: new Date().toISOString(),
      account,
      orders,
      reviews,
      returnRequests,
      notifications,
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

const deleteMyAccount = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: 'Không tìm thấy người dùng' });
    if (user.role === 'admin') {
      return res.status(400).json({ message: 'Không thể xóa tài khoản quản trị tại đây.' });
    }

    if (user.googleId) {
      const confirmEmail = String(req.body.confirmEmail || '').trim().toLowerCase();
      if (!confirmEmail || confirmEmail !== user.email) {
        return res.status(400).json({ message: 'Vui lòng nhập đúng email để xác nhận xóa tài khoản.' });
      }
    } else {
      const ok = await user.comparePassword(String(req.body.password || ''));
      if (!ok) return res.status(400).json({ message: 'Mật khẩu xác nhận không đúng.' });
    }

    const id = String(user._id);
    const hashedPassword = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10);
    await Promise.all([
      Order.updateMany(
        { user: user._id },
        {
          $set: {
            'shippingAddress.fullName': 'Khách hàng',
            'shippingAddress.phone': '',
            'shippingAddress.address': '',
            'shippingAddress.city': '',
            note: '',
          },
        }
      ),
      ReturnRequest.updateMany(
        { user: user._id },
        { $set: { reason: '', adminNote: '' } }
      ),
      Review.updateMany(
        { user: user._id },
        { $set: { name: 'Khách hàng', comment: '', images: [] } }
      ),
    ]);
    await User.updateOne(
      { _id: user._id },
      {
        $set: {
          name: 'Khách hàng',
          email: `deleted+${id}@lemon.local`,
          password: hashedPassword,
          isLocked: true,
          deletedAt: new Date(),
          emailVerified: false,
          cart: [],
          addresses: [],
          wishlist: [],
        },
        $unset: {
          googleId: 1,
          emailVerificationToken: 1,
          emailVerificationExpires: 1,
          resetPasswordToken: 1,
          resetPasswordExpires: 1,
        },
      }
    );
    await Promise.all([
      Notification.deleteMany({ user: user._id }),
      StockAlert.deleteMany({ user: user._id }),
    ]);
    res.json({ message: 'Tài khoản đã được xóa.' });
  } catch (error) {
    console.error('Lỗi xóa tài khoản:', error.message);
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

module.exports = {
  registerUser,
  loginUser,
  googleLogin,
  exportMyData,
  deleteMyAccount,
  checkEmail,
  updateUserProfile,
  verifyEmail,
  resendVerification,
  forgotPassword,
  resetPassword,
  getAddresses,
  addAddress,
  updateAddress,
  deleteAddress,
  getWishlist,
  addToWishlist,
  removeFromWishlist,
};
