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

## Tài khoản và email

Trong [cài đặt Email của Supabase Auth](https://supabase.com/dashboard/project/exybmhfdfgjasfxprxdw/auth/providers?provider=Email), đặt **Minimum password length** thành **6**, mức thấp nhất Supabase hỗ trợ. Đặt **Password Requirements** thành **No required characters** để Edge Function áp dụng quy tắc của MamboOJ: mật khẩu phải có chữ cái (hoa hoặc thường), chữ số và ký tự đặc biệt, tối đa 72 byte UTF-8. MamboOJ cũng từ chối mật khẩu dễ đoán.

1. Áp dụng đến `db/037_native_auth_email.sql`. Bản cập nhật lưu email thật trong Supabase Auth cho tài khoản đăng ký mới. Việc xác nhận email và đặt mật khẩu vẫn để tài khoản ở trạng thái chờ quản trị viên duyệt. Migration tạm dừng lịch xóa tài khoản cũ chưa được duyệt để giữ dữ liệu trong giai đoạn chuyển đổi.
2. Giữ bật **Confirm email**. Trong Supabase Authentication, dùng **Custom SMTP** của Brevo và giữ `{{ .ConfirmationURL }}` trong mẫu **Confirm sign up**, **Reset password** và **Magic link**. Đặt **Site URL** trùng với `MAMBO_SITE_URL` (mặc định là `https://mambooj.pages.dev`). Nếu phục vụ từ origin khác, thêm URL callback tương ứng vào **Redirect URLs**. Tắt theo dõi lượt bấm vào liên kết xác thực. [Cấu hình SMTP và mẫu email](https://supabase.com/docs/guides/auth/auth-smtp)
3. Kiểm tra build và test. Triển khai giao diện hỗ trợ `/auth/callback` trước khi Edge Function bắt đầu gửi liên kết mới. Sau đó deploy Edge Function từ thư mục gốc với Supabase CLI đã đăng nhập. Giữ `verify_jwt = false` cho các thao tác công khai. Các thao tác liên kết tài khoản vẫn xác thực JWT với Supabase Auth.

   ```bash
   supabase functions deploy mambo-account --project-ref exybmhfdfgjasfxprxdw
   ```

4. Dùng hộp thư thử nghiệm của dự án để kiểm tra thư đăng ký, gửi lại thư xác nhận, đăng nhập bằng email và username, xem lại username và đặt lại mật khẩu. Kiểm tra tài khoản đã xác nhận email vẫn cần quản trị viên duyệt để được nộp bài.

Kiểm tra lỗi gửi thư trong nhật ký Supabase Auth, Edge Function và Brevo. Các yêu cầu gửi lại thư và khôi phục trả thông báo chung để giữ kín địa chỉ đã đăng ký. Giữ `MAMBO_RESEND_API_KEY` và `MAMBO_MAIL_FROM` trong Edge Function Secrets cho các tài khoản cũ dùng địa chỉ nội bộ trong thời gian chuyển đổi.

### Chuyển email cho tài khoản cũ

1. Sao lưu Auth và dữ liệu MamboOJ, rồi kiểm tra bản sao trên môi trường riêng. Lập danh sách UID có email thuộc `@accounts.mambo.invalid`. Với mỗi UID, ghi nhận email liên hệ đã xác nhận, số bài nộp, rating và quyền hiện tại. Tách riêng địa chỉ trùng hoặc chưa được xác nhận để xử lý thủ công.
2. Người dùng chưa có email đăng nhập bằng username và xác nhận email qua form liên kết hiện có. Kiểm tra mỗi địa chỉ thuộc đúng một tài khoản và còn trống trong Auth. Nếu một email liên quan đến nhiều UID, yêu cầu một địa chỉ riêng đã xác nhận cho từng tài khoản trước khi chuyển.
3. Thử trên một tài khoản kiểm thử. Sau khi có bằng chứng sở hữu email, dùng Supabase Auth Admin API từ máy chủ để gọi `updateUserById(uid, { email, email_confirm: true })` trên chính UID đó. Thao tác này cập nhật email và identity đăng nhập của Auth. Giữ nguyên hồ sơ, username và dữ liệu tham chiếu UID. [API cập nhật người dùng](https://supabase.com/docs/reference/javascript/auth-admin-updateuserbyid)
4. Kiểm tra đăng nhập bằng cả hai cách, đặt lại mật khẩu, số bài nộp, rating và quyền thành viên trước khi tiếp tục từng nhóm nhỏ. Nếu một trường hợp sai, dừng nhóm và đối chiếu bản sao. Có thể phục hồi địa chỉ cũ cho UID đó qua Admin API theo biên bản chuyển đổi. Khi toàn bộ tài khoản đã chuyển, xác nhận có thể gỡ cơ chế gửi thư cũ.
