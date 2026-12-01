# Bật Turnstile khi vào web và nộp bài

1. Trong Cloudflare Turnstile, dùng widget **Managed** có hostname `mambooj.io.vn` và `mambooj.pages.dev` nếu vẫn phục vụ tên miền phụ. Đặt site key vào biến **GitHub → Settings → Secrets and variables → Actions → Variables → `VITE_TURNSTILE_SITE_KEY`**. Đặt secret key của cùng widget vào **Supabase → Edge Functions → Secrets → `MAMBO_TURNSTILE_SECRET`**. Có thể dùng lại widget đăng ký.
2. Triển khai Edge Function từ thư mục gốc trước khi bật chế độ xác minh trên frontend.

   ```sh
   supabase functions deploy mambo-account --project-ref exybmhfdfgjasfxprxdw --no-verify-jwt
   ```

3. Đặt biến GitHub Actions `VITE_TURNSTILE_PROTECTION` thành `true`, rồi chạy workflow **Deploy MamboOJ** trên `main`.
4. Chạy [`021_submit_captcha.sql`](../db/021_submit_captcha.sql) trong Supabase SQL Editor. Migration cho phép Edge Function nộp bài đã xác minh và đóng quyền gọi RPC nộp bài cũ từ trình duyệt.
5. Mở một tab mới để kiểm tra xác minh khi vào web. Đăng nhập tài khoản đã duyệt, mở một đề đang nhận bài và kiểm tra xác minh trước khi gửi code.

Xác minh khi vào web được ghi nhớ trong tab tối đa 24 giờ. Đăng nhập, đăng ký, yêu cầu email khôi phục và nộp bài có lượt xác minh riêng ở Edge Function. Nộp bài còn cần phiên đăng nhập hợp lệ. API đọc dữ liệu công khai dùng chính sách Supabase. Khi cập nhật CAPTCHA cho khôi phục tài khoản, triển khai Edge Function cùng phiên bản frontend.
