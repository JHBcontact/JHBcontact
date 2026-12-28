# Phiten Active Tee Spring 2027 — Landing Page

Mã nguồn landing page sản phẩm **Phiten Active Tee Spring 2027** (5 sắc màu — chọn biến thể Màu + Size + Số lượng, thanh toán COD / VietQR chuyển khoản, trang quản trị nội dung + hình ảnh + đơn hàng, tích hợp đầy đủ thông tin pháp lý & 5 chính sách theo chuẩn Bộ Công Thương của `phiten.vn`).

---

## 1. Cấu trúc thư mục & Chọn bản cài đặt phù hợp

Repo được đóng gói sẵn **3 biến thể** để dùng ngay tùy theo hạ tầng của website:

| Thư mục | Dành cho hạ tầng nào? | Có cần `.env` không? |
|---|---|---|
| `ladipage-export/` | **Nhúng HTML/CSS/JS thuần** vào hệ thống web có sẵn (CMS, Laravel/Node/Next/Custom Backend, LadiPage) | **Không cần `.env`** |
| `phiten-active-tee-hostinger/` *(hoặc thư mục gốc)* | **Hosting PHP + Apache/LiteSpeed** chạy độc lập (hoặc chạy ở thư mục con ví dụ `/phiten-active-tee/`) | **Cần `.env`** nếu dùng trang quản trị `/admin` & lưu đơn qua `api.php` |
| `wp-plugin/phiten-active-tee-landing/` | **Website WordPress** (cài dạng Plugin, dùng shortcode `[phiten_active_tee_landing]` hoặc Page Template `phiten-active-tee-canvas`) | **Không cần `.env`** (dùng luôn đăng nhập & database WordPress) |

---

## 2. Hướng dẫn chạy theo từng phương án

### Phương án A — Chỉ chạy Frontend thuần / Nhúng vào web chính (`ladipage-export/`)
Phù hợp nếu `phiten.vn` đã có backend riêng và chỉ cần lấy giao diện landing page:
1. Lấy toàn bộ file trong `ladipage-export/`: `index.html`, `styles.css`, `app.js`, `boot-hydrate.js`, `data/default-content.js`, `assets/`.
2. Kiểm tra 2 đoạn script trong `<head>` của `index.html` (`google-site-verification` và `GTM-5VCFQR2Z`) xem có trùng với mã theo dõi đang gắn sẵn trên web chính hay không.
3. Trong `app.js`, tại các vị trí gọi `api.php?action=submit_order` và `api.php?action=cancel_pending_qr_order`, giữ nguyên nếu chạy cùng `api.php` hoặc thay bằng API đặt hàng của web chính nếu muốn đổ đơn trực tiếp về hệ thống sẵn có của `phiten.vn`.

---

### Phương án B — Chạy bộ PHP độc lập (`phiten-active-tee-hostinger/` hoặc thư mục gốc)
*Yêu cầu:* **PHP >= 8.0** (hoạt động tốt với `7.4+`, ưu tiên `8.x`), Apache/LiteSpeed (hoặc Nginx chuyển các rule trong `.htaccess`), quyền ghi thư mục `data/` và `assets/uploads/`.

#### Bước 1: Tạo file `.env` (bắt buộc để đăng nhập `/admin`)
> Lưu ý: Trang landing page (`index.html`) hiển thị bình thường kể cả khi chưa có `.env`, nhưng trang quản trị (`/admin` / `admin.html`) và các API lưu dữ liệu trong `api.php` **yêu cầu phải cấu hình `.env`** (`PHITEN_ADMIN_USER` và `PHITEN_ADMIN_PASS_HASH`).

`api.php` tự tìm file `.env` theo thứ tự:
1. `dirname(__DIR__) . '/.env'` *(thư mục cha bên ngoài webroot — khuyến nghị trên production)*
2. `__DIR__ . '/.env'` *(cùng cấp với `api.php`, đã được `.htaccess` chặn truy cập trực tiếp qua HTTP)*

Copy `.env.example` thành `.env` và điền các biến:

```ini
PHITEN_APP_ENV=production
PHITEN_FORCE_HTTPS=true
PHITEN_COOKIE_SECURE=auto

# Tên đăng nhập Admin & Mật khẩu dạng HASH (KHÔNG điền plain-text)
PHITEN_ADMIN_USER=admin
PHITEN_ADMIN_PASS_HASH=$argon2id$...

# Chống brute-force đăng nhập (mặc định 5 lần sai / 600 giây)
PHITEN_RATE_LIMIT_MAX=5
PHITEN_RATE_LIMIT_WINDOW=600

# (Tùy chọn) Cấu hình gửi email thông báo đơn hàng qua SMTP
# PHITEN_SMTP_HOST=smtp.gmail.com
# PHITEN_SMTP_PORT=465
# PHITEN_SMTP_USER=
# PHITEN_SMTP_PASS=
```

Lệnh tạo chuỗi `PHITEN_ADMIN_PASS_HASH` bằng PHP CLI:
```bash
php -r "echo password_hash('MatKhauManhCuaBan', PASSWORD_ARGON2ID) . PHP_EOL;"
```
*(Nếu PHP máy chủ không hỗ trợ Argon2id, thay `PASSWORD_ARGON2ID` bằng `PASSWORD_BCRYPT`.)*

#### Bước 2: Chạy thử trên máy local (`127.0.0.1` / `localhost`)
`api.php` mặc định đã tự nhận diện loopback (`127.0.0.1` / `localhost`) để cho phép chạy HTTP local với `PHITEN_COOKIE_SECURE=auto`. Khi chạy thử local, có thể giữ nguyên `.env` trên hoặc bật log lỗi dev bằng `PHITEN_APP_ENV=development` (nếu chạy qua domain ảo local như `http://phiten.test` thì thêm `PHITEN_FORCE_HTTPS=false` và `PHITEN_COOKIE_SECURE=false`).

Chạy PHP built-in server ngay trong thư mục dự án (hoặc `phiten-active-tee-hostinger/`):
```bash
php -S 127.0.0.1:8080
```
- Trang Landing Page: `http://127.0.0.1:8080/`
- Trang Quản Trị Admin: `http://127.0.0.1:8080/admin.html` *(trên Apache/LiteSpeed đã có `.htaccess` rewrite `/admin` -> `/admin.html`)*

> **Lưu ý khi dùng Nginx (không đọc `.htaccess`):** Cần cấu hình tương đương để chặn HTTP truy cập vào `.env`, thư mục `data/`, và điều hướng `/admin` -> `/admin.html`. Nếu đặt ở thư mục con (ví dụ `phiten.vn/phiten-active-tee/`), kiểm tra xem `.htaccess` ở thư mục gốc website chính có xung đột rewrite hoặc `Content-Security-Policy` hay không.

---

### Phương án C — Cài lên WordPress (`wp-plugin/phiten-active-tee-landing/`)
1. Copy thư mục `wp-plugin/phiten-active-tee-landing` vào `wp-content/plugins/` (hoặc nén lại thành `.zip` rồi tải lên trong **WP Admin -> Plugins -> Add New -> Upload Plugin**) và bấm **Activate**.
2. Tạo Page mới trong WordPress:
   - Chọn **Page Template** tên `Phiten Active Tee (Toàn màn hình)` (hoặc chèn shortcode `[phiten_active_tee_landing]` vào trang).
   - Đặt đường dẫn (Slug) mong muốn, ví dụ `/phiten-active-tee`.
3. Vào mục **Phiten Active Tee** trong menu trái WP Admin để:
   - Theo dõi & xuất đơn hàng CSV (`phiten_order`).
   - Chỉnh sửa nội dung text, link Bộ Công Thương (`legal.bctUrl`), email nhận thông báo đơn hàng và script `<head>`.

---

## 3. Các file dữ liệu nhạy cảm được loại trừ trên Git
`.gitignore` đã tự động loại trừ:
- `.env` (chứa hash mật khẩu & thông tin SMTP production)
- `data/*.json` (đơn hàng thực tế `orders.json`, cấu hình runtime `content.json`, cấu hình SMTP/notify, log giới hạn đăng nhập)
- `assets/uploads/` (ảnh người dùng tải lên qua Admin)
- `*.zip`, `*.log`
