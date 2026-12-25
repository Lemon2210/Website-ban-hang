# Tài liệu đồ án – LEMON FASHION

## 1. Giới thiệu

LEMON FASHION là hệ thống thương mại điện tử bán quần áo và phụ kiện thời trang, gồm giao diện khách hàng và trang quản trị. Hệ thống được xây dựng nhằm giải quyết các nghiệp vụ thực tế của một cửa hàng thời trang: trưng bày sản phẩm theo mùa, bán hàng và thanh toán trực tuyến, quản lý tồn kho theo biến thể, chăm sóc khách hàng sau bán và thống kê vận hành.

Điểm nhấn của phiên bản này là **hệ thống chiến dịch lễ hội theo mùa**: quản trị viên có thể cấu hình chiến dịch Noel hoặc Tết với thời gian bắt đầu/kết thúc, thanh thông báo đầu trang, nội dung hero, đếm ngược và sản phẩm nổi bật; giao diện cửa hàng tự động đổi màu sắc và nội dung theo chiến dịch đang hoạt động.

## 2. Mục tiêu

- Giao diện hiện đại, thân thiện điện thoại, đáp ứng nhu cầu mua sắm thực tế.
- Tách bạch rõ phía khách hàng và quản trị, bảo vệ các route bằng JWT và phân quyền admin.
- Tự động hoá các nghiệp vụ lặp lại: email cập nhật đơn hàng, thông báo có hàng, tính phí vận chuyển, thống kê.
- Có khả năng kiểm thử và tài liệu hoá để phục vụ bảo vệ đồ án và bàn giao vận hành.

## 3. Kiến trúc hệ thống

```
React SPA (client/)
   │  axios /api
   ▼
Express REST API (server/)
   ├── MongoDB Atlas (Mongoose models)
   ├── Resend email (tùy chọn, fallback ghi log)
   ├── Cloudinary (upload ảnh)
   ├── MoMo / VNPay (thanh toán)
   └── Dialogflow (chatbot, fallback nội bộ)
```

- **Frontend**: React 19, React Router, Bootstrap 5 + React-Bootstrap, Recharts, Sonner toast, Lucide/React Bootstrap Icons.
- **Backend**: Node.js, Express 4, Mongoose 8, JWT, bcrypt.
- **Cơ sở dữ liệu**: MongoDB. Các collection chính: `users`, `products`, `inventories`, `categories`, `stores`, `orders`, `coupons`, `reviews`, `returnrequests`, `notifications` và các collection mới `campaigns`, `settings`, `stockalerts`, `auditlogs`.
- **Triển khai giả định**: tải thấp, một tiến trình Node/Express, một cụm MongoDB, một quản trị viên.

## 4. Các chức năng đã xây dựng

### 4.1. Trang khách hàng

| Nhóm | Chức năng |
|------|-----------|
| Trang chủ | Hero theo chiến dịch + countdown, thanh cam kết, tab danh mục, sản phẩm nổi bật/mới/khuyến mãi, banner hướng dẫn size, skeleton loading |
| Giao diện lễ hội | Theme Noel/Tết tự động đổi theo chiến dịch đang chạy, thanh thông báo đầu trang, màu nhấn theo theme; trang admin luôn trung tính |
| Sản phẩm | Danh sách, lọc theo giới tính/danh mục/size/màu/giá/khuyến mãi, tìm kiếm, sắp xếp, phân trang; chi tiết có thư viện ảnh, chọn biến thể, tồn kho |
| Giỏ hàng & thanh toán | Thêm nhanh từ thẻ sản phẩm, cập nhật số lượng, mã giảm giá, sổ địa chỉ, phí ship động + ngưỡng miễn phí ship, COD/MoMo |
| Tài khoản | Đăng ký/đăng nhập, xác thực email, quên/đặt lại mật khẩu, hồ sơ, đổi mật khẩu, sổ địa chỉ, yêu thích |
| Đơn hàng | Lịch sử, chi tiết, timeline trạng thái, hủy đơn, yêu cầu trả hàng, thông báo trong ứng dụng, email cập nhật |
| Sau bán | Đánh giá có kiểm chứng "đã mua hàng", báo có hàng khi biến thể hết kho, chatbot tư vấn |
| SEO & tiện ích | Meta title/description, Open Graph, JSON-LD, `robots.txt`, `sitemap.xml`, điều hướng mobile, nút lên đầu trang |

### 4.2. Trang quản trị

- **Dashboard**: doanh thu theo ngày/tháng/năm, biểu đồ, sản phẩm bán chạy/bán chậm, top đánh giá, cảnh báo tồn kho thấp, số đơn hủy, tỷ lệ hủy, số yêu cầu trả hàng, tỷ lệ trả hàng, xuất Excel.
- **Sản phẩm & kho**: CRUD sản phẩm, biến thể, upload ảnh, kiểm tra SKU trùng, giảm giá hàng loạt.
- **Danh mục**: quản lý cây danh mục 3 cấp.
- **Đơn hàng**: lọc theo trạng thái, thanh toán, ngày, từ khóa; xem chi tiết; cập nhật trạng thái; hủy đơn; xuất Excel.
- **Trả hàng**: duyệt/từ chối yêu cầu trả hàng, hoàn kho, hoàn tiền.
- **Tài khoản & khách hàng**: phân quyền, khóa/mở khóa tài khoản, lịch sử mua hàng.
- **Khuyến mãi**: mã giảm giá, chiến dịch giảm giá hàng loạt.
- **Đánh giá**: xem, tìm kiếm, ẩn/hiện (tính lại điểm sản phẩm), xóa.
- **Chiến dịch & Theme**: CRUD chiến dịch lễ hội, chọn theme, mẫu nhanh Noel 2026/Tết 2027, xem trước giao diện.
- **Cấu hình vận chuyển**: phí ship, ngưỡng miễn phí ship.
- **Nhật ký Admin**: ghi lại thao tác quan trọng, phân trang.

## 5. Thiết kế dữ liệu mới

### Campaign
`name`, `theme` (`default|noel|tet`), `title`, `subtitle`, `announcement`, `ctaText`, `ctaLink`, `bannerImageUrl`, `startAt`, `endAt`, `isActive`, `showCountdown`, `products[]`, `timestamps`.
Chỉ chiến dịch `isActive=true` và nằm trong khoảng thời gian mới hiển thị ở cửa hàng (truy vấn `GET /api/campaigns/active`).

### Setting
`key` (mặc định `store`), `shippingFee`, `freeShippingThreshold`.
Phí vận chuyển = 0 nếu `freeShippingThreshold > 0` và giá trị sản phẩm ≥ ngưỡng, ngược lại dùng `shippingFee`.

### StockAlert
`user`, `email`, `product`, `sku`, `notifiedAt`.
Tham chiếu theo `product + sku` để không phụ thuộc ID Inventory (khi cập nhật sản phẩm, Inventory có thể được tạo lại). Khi tồn kho biến thể tăng trở lại, hệ thống gửi thông báo trong ứng dụng + email và đánh dấu `notifiedAt`.

### AuditLog
`admin`, `adminName`, `action`, `targetType`, `targetId`, `details`, `createdAt`.
Ghi nhận các thao tác: sản phẩm, đơn hàng, khách hàng, đánh giá, chiến dịch, cấu hình, giảm giá hàng loạt, xử lý trả hàng.

### Review (bổ sung)
`isHidden`: đánh giá bị ẩn không hiển thị công khai và không được tính vào điểm đánh giá trung bình.

## 6. API mới / cập nhật

| Phương thức | Đường dẫn | Quyền | Mô tả |
|-------------|-----------|-------|-------|
| GET | `/health` | Public | Trạng thái API và kết nối DB |
| GET | `/robots.txt` | Public | Cấu hình crawler, trỏ sitemap |
| GET | `/sitemap.xml` | Public | Sitemap trang chủ + sản phẩm |
| GET | `/api/campaigns/active` | Public | Chiến dịch đang chạy + giờ server |
| GET | `/api/settings/public` | Public | Phí ship & ngưỡng miễn phí ship |
| POST | `/api/products/stock-alerts` | User | Đăng ký nhận thông báo có hàng (`productId`, `sku`) |
| GET/POST | `/api/admin/campaigns` | Admin | Danh sách / tạo chiến dịch |
| PUT/DELETE | `/api/admin/campaigns/:id` | Admin | Cập nhật / xóa chiến dịch |
| GET/PUT | `/api/admin/settings` | Admin | Đọc / cập nhật cấu hình vận chuyển |
| PUT | `/api/admin/reviews/:id/visibility` | Admin | Ẩn / hiện đánh giá |
| GET | `/api/admin/audit-logs` | Admin | Nhật ký admin (phân trang) |

Các API cũ được mở rộng:
- `GET /api/products` trả thêm `defaultInventoryId` cho thao tác thêm nhanh vào giỏ.
- `POST /api/orders` tính phí ship theo cấu hình và gửi email xác nhận; các API đổi trạng thái/hủy/trả hàng gửi email cập nhật.
- `GET /api/admin/stats` trả thêm `cancelledOrders`, `returnRequestsCount`, `cancellationRate`, `returnRate`.

## 7. Bảo mật & vận hành

- Mật khẩu băm bằng bcrypt; xác thực bằng JWT; phân quyền admin ở middleware.
- Giới hạn tần suất (rate limit) trong bộ nhớ cho đăng nhập/đăng ký/quên mật khẩu, xác thực email và chatbot.
- Lưu ý giới hạn rate limit trong bộ nhớ: phù hợp một tiến trình; nâng cấp sang Redis/store dùng chung khi chạy nhiều instance.
- Giới hạn kích thước JSON body `2mb`.
- Email gửi qua Resend khi có `RESEND_API_KEY`; nếu chưa cấu hình sẽ ghi log `[MAIL:DEV]` để phát triển.
- Không thêm dependency mới cho Gói 1–3.

## 8. Kiểm thử

- Unit test backend bằng `node --test` tại `server/tests/unit.test.js`: kiểm tra tính giá giảm, tổng tồn kho, phí ship theo ngưỡng, mã giảm giá, biên thời gian chiến dịch.
- Kiểm tra cú pháp toàn bộ file server bằng `node --check`.
- Build frontend bằng `npm run build` (các cảnh báo ESLint tồn tại từ trước ở một số trang admin cũ, không ảnh hưởng chức năng).
- Kiểm thử thủ công/End-to-end các luồng: xem trang chủ theo theme, admin tạo chiến dịch, cấu hình ship, báo có hàng, ẩn/hiện đánh giá, audit log.

## 9. Hướng dẫn cài đặt & triển khai

1. Cài Node.js 18+ và tạo MongoDB Atlas (hoặc MongoDB local).
2. Trong `server/`: sao chép `.env.example` → `.env`, điền `MONGODB_URI`, `JWT_SECRET`, `CLIENT_URL`, cấu hình email/Cloudinary/thanh toán nếu dùng.
3. `npm install` → `npm run seed:campaigns` (tạo chiến dịch mẫu Noel 2026 và Tết 2027) → `npm run server`.
4. Trong `client/`: `npm install` → `npm start` (dev, proxy sang cổng 5000) hoặc `npm run build`.
5. Khi triển khai production: cập nhật URL API trong `client/src/api.js`, đặt `CLIENT_URL` đúng tên miền, cấu hình biến môi trường trên Render/Vercel, bật `RESEND_API_KEY` để gửi email thật.

### Mẫu chiến dịch có sẵn

| Chiến dịch | Theme | Thời gian | Trạng thái tại 20/12/2026 |
|------------|-------|-----------|----------------------------|
| Noel 2026 | `noel` | 01/12/2026 – 31/12/2026 | Đang chạy |
| Tết 2027 | `tet` | 15/01/2027 – 21/02/2027 | Sắp diễn ra |

Có thể tạo lại/xem trước trong `Admin → Chiến dịch & Theme`. Một chiến dịch khác đang bật trùng thời gian sẽ được ưu tiên theo `startAt` mới nhất.

## 10. Hạn chế và hướng phát triển

- Rate limit lưu trong bộ nhớ, cần chuyển sang Redis khi mở rộng nhiều máy chủ.
- Ảnh upload phụ thuộc Cloudinary; khi chưa cấu hình cần dùng URL ảnh có sẵn.
- Chưa có website SSG/SSR cho SEO tuyệt đối (meta/JSON-LD cập nhật phía client; sitemap và robots phục vụ từ backend).
- Trừ kho khi đặt hàng chưa dùng transaction/giao dịch nguyên tử; với lưu lượng thấp hiện tại chấp nhận được, cần nâng cấp khi tải tăng.
- Email/thanh toán phụ thuộc dịch vụ bên thứ ba (Resend, MoMo).
- Một số cảnh báo ESLint cũ còn tồn tại ở các trang admin không thuộc phạm vi nâng cấp này.
