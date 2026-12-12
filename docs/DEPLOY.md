# Supabase và Cloudflare Pages

## Kết nối Supabase

Project MamboOJ đang dùng `https://exybmhfdfgjasfxprxdw.supabase.co`. Các bảng và 24 đề đã được cài vào project này. Nếu phục hồi sang một project mới, mở SQL Editor của project mới và chạy các file `db/001_core.sql` đến `db/007_member_rejection.sql` theo thứ tự. Không áp lại các migration khởi tạo lên project đã cài. Tạo lại SQL seed bằng `python3 scripts/seed.py` nếu đã sửa catalog gốc.

1. Mở **Authentication → Users → Add user → Create new user**, nhập thông tin của chính bạn và dùng tùy chọn xác nhận email ngay nếu dashboard cung cấp. Dùng mật khẩu riêng cho MamboOJ. Supabase tự sinh hồ sơ Mambo.
2. Lấy UID của tài khoản vừa tạo. Dùng SQL Editor của project để cấp quyền cho **đúng UID của chủ dự án**.

```sql
update public.mambo_profiles
set enabled=true, is_admin=true
where id='THAY_BANG_UUID_CUA_CHU_DU_AN'::uuid
returning id, handle, is_admin;
```

3. Kết quả phải đúng một dòng. Đăng nhập MamboOJ và kiểm tra mục **Quản trị**. Giữ việc duyệt thành viên trong Admin cho giai đoạn Beta.
4. Trong **Authentication → URL Configuration**, đặt Site URL và allowlist callback đúng tên miền đang phục vụ. Email đăng ký và khôi phục sử dụng cấu hình ở phần Tài khoản bên dưới.
5. Khi restore sang project mới, chỉ đưa publishable key vào frontend. Service-role key, mật khẩu DB và worker token không được dùng trong mã web.

Project Free có thể bị tạm dừng khi ít hoạt động. Nếu giao diện báo dữ liệu không phản hồi, kiểm tra trạng thái project và Resume trong dashboard. Giao diện chỉ báo Pending sau khi DB xác nhận bài đã được lưu.

Áp dụng `db/007_member_rejection.sql` một lần trên project đã chạy migration 006 trước khi triển khai giao diện có nút **Từ chối**. Quản trị viên có thể duyệt lại thành viên đã từ chối trong mục **Thành viên**.

## Thi ảo sau giờ thi

Với cơ sở dữ liệu đã chạy đến migration 045, chạy `db/046_virtual_contest_submissions.sql` trước khi cập nhật giao diện. Thành viên có quyền xem đề mở **Kỳ thi → Thi ảo**, chọn đề và nộp như bình thường. Máy chủ đánh dấu bài nộp từ thời điểm kết thúc là `is_virtual`, kể cả khi đã chốt rating. Bài thi ảo được chấm và lưu trong lịch sử, không tính vào bảng xếp hạng chính thức hay rating. Các bài đã nộp trước khi cập nhật vẫn giữ nguyên kết quả.

## Cloudflare Pages

**Direct Upload** dùng artifact được tạo từ nội dung của `dist/`, trong đó `index.html` nằm ở gốc ZIP.

1. Mở **Workers & Pages → Create application → Pages → Direct Upload**. Chọn tài khoản và project MamboOJ của bạn.
2. Đối với bản Beta giới hạn khách, cấu hình bảo vệ bằng Cloudflare Access cho đúng host trước khi chia sẻ URL. Chính sách Access cho preview không tự bảo vệ tên miền production. Kiểm tra cả hai bằng cửa sổ chưa đăng nhập nếu dùng hai môi trường.
3. Upload gói frontend hoặc dùng Wrangler với phiên Cloudflare của bạn, ví dụ `npx wrangler pages deploy dist --project-name mambooj`.
4. Cập nhật Site URL/allowlist trong Supabase rồi kiểm tra đăng nhập, mở đề và nộp bài. Kiểm tra tối thiểu trang `/#/problems/MBO001` và trạng thái worker.

Với Git build, dùng một repo riêng tư, Node.js 22, lệnh `npm run build`, output `dist` và hai biến `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`. Nếu dùng repo source này, test ẩn có trong cây mã Git nhưng không được chứa trong `dist/`.

## Bài tập và cuộc thi

**Quản trị → Bài tập** cho phép tạo, sửa và lưu trữ đề. Nội dung hỗ trợ Markdown và LaTeX giữa cặp `$`. Đưa sample vào mục ví dụ. Tệp riêng tư chứa một mảng test hoặc object như sau.

```json
{
  "cases": [
    {"input":"2 3\n","expected":"5\n","group_no":1},
    {"input":"100 200\n","expected":"300\n","group_no":2}
  ],
  "weights":{"1":40,"2":60}
}
```

Tổng điểm trọng số là 100. Nhóm chỉ có điểm khi toàn bộ test của nhóm pass. Bản Beta so sánh token theo byte và bỏ qua khác biệt khoảng trắng, chưa có checker tùy chỉnh. Với mảng test gồm một nhóm, đặt `group_no: 1`. Chỉnh sửa bài có test sẵn có thể giữ test cũ bằng cách bỏ trống ô tệp. Sau khi cập nhật, bài nộp mới dùng phiên bản mới. **Chấm lại** tạo một lượt chấm cho submission đã kết thúc và lấy phiên bản đề hiện hành.

Kỳ thi có thời gian bắt đầu/kết thúc và danh sách mã đề. Muốn giữ bí mật đề trước giờ thi, tạo đề riêng và bỏ chọn **Công bố trong kho bài**. ICPC xếp theo số bài AC rồi penalty gồm phút tới AC đầu tiên và 20 phút cho mỗi lần sai trước AC, bỏ qua CE. IOI lấy điểm cao nhất mỗi bài.

Áp dụng [`db/034_problem_ratings.sql`](../db/034_problem_ratings.sql) để cập nhật rating và điểm tối đa của bài đã có. Bảng xếp hạng luyện tập lấy tỷ lệ chấm tốt nhất của mỗi người trên từng bài nhân với rating của bài đó. Ví dụ, đạt 60% ở bài rating 1500 được 900 điểm. Bài nộp cũ được quy đổi khi đọc bảng xếp hạng.

## Thứ tự chấm bài

Hàng chấm ưu tiên bài nộp của tài khoản quản trị (`mambo_profiles.is_admin`), sau đó chấm theo thứ tự nộp trước–trước (`created_at`, rồi `id`). Áp dụng `db/032_queue_priority.sql` một lần trong SQL Editor; không cần deploy lại edge function. Chấm lại giữ thời điểm nộp gốc nên vẫn xếp theo lượt nộp ban đầu.

## Giới hạn thời gian nộp bài

Chỉ còn giới hạn khoảng cách giữa hai bài nộp của cùng một tài khoản: mặc định 15 giây. Không chặn mã nguồn trùng, không giới hạn số bài mỗi phút/giờ và không tạm khoá tài khoản. Guard kiểm tra ngay trong PostgreSQL nên không thể bỏ qua bằng cách gọi API trực tiếp.

Với database đã chạy `031`, chỉ cần chạy `db/033_cooldown_only.sql` một lần trong SQL Editor. Với database mới, deploy edge function `mambo-account` trước rồi chạy lần lượt `031`, `032`, `033`.

Chỉnh thời gian chờ trong SQL Editor:

```sql
update mambo_private.submission_policy
set min_interval_seconds = 20
where singleton;
```

CAPTCHA Turnstile ở trang nộp bài vẫn là lớp bổ sung khi `VITE_TURNSTILE_PROTECTION=true`.

Khi dán migration vào SQL Editor, phải giữ đúng bảng mã UTF-8. Mở file bằng VS Code/Notepad rồi copy, hoặc trên Windows PowerShell dùng `[IO.File]::ReadAllText('<đường dẫn>', [Text.Encoding]::UTF8) | Set-Clipboard`. Không dùng `Get-Content -Raw` mặc định của Windows PowerShell 5.1 vì lệnh này đọc sai bảng mã và làm hỏng chữ tiếng Việt trong function.

## Sao lưu

Dùng [hướng dẫn sao lưu bằng CLI của Supabase](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore) để lưu schema, dữ liệu Auth và dữ liệu các bảng Mambo, gồm schema `mambo_private`. Lưu file dump và gói đề ở nơi riêng. Diễn tập phục hồi trên project khác trước khi dựa vào bản sao. Khi restore, đăng ký worker key mới nếu bản cũ không còn được bảo quản.

[Tài liệu Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/) · [Bảo vệ preview bằng Cloudflare Access](https://developers.cloudflare.com/pages/configuration/preview-deployments/) · [Supabase Project Pausing](https://supabase.com/docs/guides/platform/free-project-pausing) 

## Tài khoản và email dùng chung

Tài khoản mới chỉ được tạo sau khi người dùng mở liên kết xác nhận và đặt mật khẩu. Supabase Auth lưu một email nội bộ duy nhất cho mỗi tài khoản mới. Email liên hệ được lưu trong bảng riêng và có thể dùng chung. Tài khoản đã có giữ nguyên UID, email Auth, username, mật khẩu và trạng thái duyệt. Tài khoản Supabase cũ chờ xác nhận có thể dùng form gửi lại với đúng username và địa chỉ đã đăng ký. Với yêu cầu đăng ký mới quá 7 ngày, gửi lại từ form đăng ký.

### Cấu hình thủ công

1. **Brevo**. Xác thực miền `mambooj.io.vn` bằng các bản ghi DNS Brevo cung cấp rồi xác nhận địa chỉ gửi `noreply@mambooj.io.vn`. Tạo API key dành cho Transactional Email. Tắt theo dõi lượt bấm cho thư tài khoản để liên kết không bị viết lại. [Gửi thư qua Brevo API](https://developers.brevo.com/reference/sendtransacemail)
2. **Supabase → Edge Functions → Secrets**. Lưu API key vào `MAMBO_BREVO_API_KEY`. Đặt `MAMBO_SITE_URL=https://mambooj.io.vn` và giữ `MAMBO_TURNSTILE_SECRET` khớp với site key của widget. Chỉ thêm origin phát triển cần thiết qua `MAMBO_AUTH_ORIGINS`. Giữ mọi khóa bí mật trong backend. Edge Function dùng khóa Supabase do nền tảng cung cấp. [Edge Function Secrets](https://supabase.com/docs/guides/functions/secrets)
3. **Supabase → Authentication**. Giữ bật nhà cung cấp Email và **Confirm email**. Tắt **Allow new users to sign up** cho đăng ký trực tiếp vào Auth. MamboOJ tạo tài khoản qua Admin API sau khi xác minh email. Đặt **Site URL** thành `https://mambooj.io.vn`, **Email OTP Expiration** thành 1.800 giây, **Minimum password length** thành 6 và **Password Requirements** thành **No required characters**. MamboOJ kiểm tra chữ cái, chữ số, ký tự đặc biệt và giới hạn 72 byte ở backend. [Cấu hình Auth](https://supabase.com/docs/guides/auth/general-configuration)
4. **Supabase → Authentication → Hooks**. Tạo cấu hình **Send Email Hook → HTTPS** cho `https://exybmhfdfgjasfxprxdw.supabase.co/functions/v1/mambo-send-email-hook`. Sao chép bí mật ký có tiền tố `v1,whsec_` vào Edge Function Secrets với tên `MAMBO_SEND_EMAIL_HOOK_SECRET`. Kích hoạt hook trong bước chuyển đổi bên dưới. Hook xác minh chữ ký và chặn luồng gửi thư trực tiếp qua Supabase Auth. `mambo-account` gửi thư qua Brevo API sau các kiểm tra CAPTCHA và giới hạn yêu cầu. Luồng tài khoản này dùng API key Brevo. [Send Email Hook](https://supabase.com/docs/guides/auth/auth-hooks/send-email-hook)
5. **Cloudflare Turnstile**. Kiểm tra widget cho phép hostname `mambooj.io.vn` và site key đang dùng trong GitHub Actions. Xem [cấu hình Turnstile](TURNSTILE.md).

### Thứ tự triển khai

1. Sao lưu database và Auth, gồm schema `mambo_private`. Chạy `npm ci`, `npm run test:db`, `deno test --no-lock --node-modules-dir=none --allow-env tests/auth-edge.test.ts` và `npm run build`. Diễn tập trên dự án riêng với hộp thư kiểm thử và ít nhất hai tài khoản dùng chung email.
2. Kiểm tra production có migration `037_native_auth_email.sql` rồi áp dụng `db/038_shared_contact_email.sql` qua SQL Editor. Migration không xóa hoặc chuyển đổi tài khoản. Giữ lịch `mambo-expired-signups` ở trạng thái dừng như migration 037.
3. Triển khai hai Edge Functions với cấu hình JWT trong `supabase/config.toml`. Sau khi đã đặt khóa Brevo và khóa ký hook, triển khai giao diện và bật Send Email Hook trong cùng đợt chuyển đổi. Nếu mở liên kết Supabase cũ sau đợt chuyển đổi, người dùng được hướng dẫn yêu cầu thư mới.

   ```bash
   supabase functions deploy mambo-send-email-hook --project-ref exybmhfdfgjasfxprxdw
   supabase functions deploy mambo-account --project-ref exybmhfdfgjasfxprxdw
   ```

4. Sau khi GitHub Actions triển khai Cloudflare Pages, xác minh trên `mambooj.io.vn` bằng hai tài khoản có cùng hộp thư. Kiểm tra gửi lại và từ chối liên kết hết hạn hoặc đã dùng, đăng nhập riêng theo username, quên username chỉ gửi danh sách qua thư, và đặt lại mật khẩu chỉ đổi đúng tài khoản. Kiểm tra đổi mật khẩu cần mật khẩu hiện tại, tài khoản cũ giữ UID và dữ liệu, quản trị viên vẫn duyệt và từ chối được thành viên. Dùng nhật ký Edge Functions và Brevo để kiểm tra giao thư.

Nếu phải quay lại mã trước khi có đăng ký dùng chung, phục hồi cấu hình Auth Hooks và Edge Functions cùng bản giao diện tương ứng. Sau khi có tài khoản dùng chung, giữ migration 038 và sửa tiến vì khôi phục ràng buộc email duy nhất sẽ xung đột với các tài khoản đó.
