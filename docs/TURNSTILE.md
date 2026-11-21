# Bật Turnstile khi vào web và nộp bài

1. Trong Cloudflare Turnstile, dùng widget **Managed** có hostname `mambooj.pages.dev`. Đặt site key vào biến **GitHub → Settings → Secrets and variables → Actions → Variables → `VITE_TURNSTILE_SITE_KEY`**. Đặt secret key của cùng widget vào **Supabase → Edge Functions → Secrets → `MAMBO_TURNSTILE_SECRET`**. Có thể dùng lại widget đăng ký.
2. Triển khai Edge Function từ thư mục gốc trước khi bật chế độ xác minh trên frontend.

   ```sh
   supabase functions deploy mambo-account --project-ref exybmhfdfgjasfxprxdw --no-verify-jwt
   ```

3. Đặt biến GitHub Actions `VITE_TURNSTILE_PROTECTION` thành `true`, rồi chạy workflow **Deploy MamboOJ** trên `main`.
4. Chạy [`021_submit_captcha.sql`](../db/021_submit_captcha.sql) trong Supabase SQL Editor. Migration cho phép Edge Function nộp bài đã xác minh và đóng quyền gọi RPC nộp bài cũ từ trình duyệt.
5. Mở một tab mới để kiểm tra xác minh khi vào web. Đăng nhập tài khoản đã duyệt, mở một đề đang nhận bài và kiểm tra xác minh trước khi gửi code.

Xác minh khi vào web được ghi nhớ trong tab tối đa 24 giờ. Trang đăng ký gửi lại xác nhận đã ký từ lần vào web. Trang đăng nhập và đăng ký không hiển thị thêm CAPTCHA khi chế độ này được bật. API đọc dữ liệu công khai vẫn dùng chính sách Supabase hiện có. Mỗi lượt gửi bài xác minh riêng ở Edge Function và cần phiên đăng nhập hợp lệ.
