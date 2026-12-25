# LEMON FASHION – Website bán hàng thời trang

Đồ án website thương mại điện tử thời trang (React 19 + Express + MongoDB), hỗ trợ cửa hàng thực tế với giao diện lễ hội theo mùa (Noel, Tết), quản trị đơn hàng, khuyến mãi, đánh giá, bồi hoàn và thống kê.

## Cấu trúc thư mục

- `client/` – ứng dụng React (Create React App), Bootstrap 5 + React-Bootstrap.
- `server/` – API Express + Mongoose.
- `docs/THESIS.md` – tài liệu mô tả đồ án, kiến trúc, chức năng và hướng phát triển.

## Chạy nhanh trên máy

Yêu cầu: Node.js 18+, MongoDB (local hoặc Atlas).

```bash
# 1. Backend
cd server
cp .env.example .env      # điền MONGODB_URI, JWT_SECRET, ...
npm install
npm run seed:campaigns    # tạo sẵn chiến dịch mẫu Noel 2026 & Tết 2027
npm run server            # http://localhost:5000

# 2. Frontend (mở terminal khác)
cd client
npm install
npm start                 # http://localhost:3000 (proxy /api -> localhost:5000)
```

Kiểm thử backend (Node built-in test runner):

```bash
cd server
npm test
```

Build frontend:

```bash
cd client
npm run build
```

> Lưu ý: `client/src/api.js` dùng URL API production hardcode khi `NODE_ENV=production`. Khi chạy local hãy dùng `npm start`. Khi triển khai thật, cập nhật URL API trong `client/src/api.js` và `CLIENT_URL` trong `server/.env`.

## Tính năng chính

**Khách hàng**
- Trang chủ mới: hero theo chiến dịch, đếm ngược, cam kết mua sắm, sản phẩm mới, khuyến mãi, skeleton loading.
- Giao diện lễ hội tự động theo chiến dịch: Noel (`data-theme="noel"`), Tết (`data-theme="tet"`), thanh thông báo đầu trang.
- Tìm kiếm/lọc sản phẩm, giỏ hàng, mã giảm giá, thanh toán COD/MoMo, phí ship động + miễn phí ship theo ngưỡng.
- Đăng ký nhận thông báo khi biến thể hết hàng có hàng trở lại.
- Đơn hàng: theo dõi trạng thái, hủy đơn, yêu cầu trả hàng, email cập nhật đơn hàng.
- Yêu thích, đánh giá đã mua hàng, sổ địa chỉ, chatbot, SEO/OG/JSON-LD.

**Quản trị**
- Thống kê doanh thu, sản phẩm bán chạy, tỷ lệ hủy đơn, tỷ lệ trả hàng, xuất Excel.
- Quản lý sản phẩm/kho, đơn hàng, khách hàng, mã giảm giá, giảm giá hàng loạt, trả hàng.
- Duyệt ẩn/hiện/xóa đánh giá.
- Quản lý chiến dịch lễ hội (Noel/Tết) kèm mẫu nhanh và xem trước giao diện.
- Cấu hình phí vận chuyển & ngưỡng miễn phí ship.
- Nhật ký hoạt động admin (audit log).

## Biến môi trường

Xem mẫu tại `server/.env.example`. Các nhóm chính: kết nối MongoDB, JWT, URL client, email Resend (bỏ trống sẽ ghi log `[MAIL:DEV]`), reCAPTCHA, Cloudinary, VNPay/MoMo, Dialogflow.
