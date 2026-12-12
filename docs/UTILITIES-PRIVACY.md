# Chính sách quyền riêng tư MamboOJ Utilities

Trang công khai: `https://mambooj.io.vn/utilities/privacy`.
Tiếng Anh: `https://mambooj.io.vn/utilities/privacy?lang=en`.
Đầu mối hỗ trợ và quyền riêng tư đã được chủ dự án xác nhận: `mambooj367@gmail.com`.

## Cách phục vụ trang

`web/utilities/privacy.html` là entry HTML riêng trong bản build Vite. Cloudflare
Pages tự phục vụ URL sạch `/utilities/privacy` từ tệp HTML tương ứng.
Không thêm rewrite sang `.html`, vì có thể lặp với canonical redirect của Pages. Trang không mount `App`, `VisitCaptcha`, Supabase hoặc công cụ biên tập.
Nội dung đầy đủ của cả hai ngôn ngữ có sẵn trong HTML; khi tắt JavaScript, cả
hai bản đều hiện. JavaScript chỉ cung cấp bộ chọn ngôn ngữ, theme và Giảm chuyển
động theo giao diện hiện có. `?lang=vi` / `?lang=en` ưu tiên lựa chọn ngôn ngữ
được lưu trong trình duyệt.

Trang giới thiệu bản tải Utilities có liên kết đến chính sách. Người đọc có
thể mở URL công khai ở trên mà không cần vượt qua cổng CAPTCHA của website.
Đường dẫn này có thể dùng trong trường Privacy policy URL của Partner Center
sau khi thay đổi website được triển khai. Việc thêm trang không tự cập nhật
listing Microsoft Store.

## Đối chiếu mã nguồn ngày 02/12/2026

| Nội dung công bố | Nguồn kiểm tra |
| --- | --- |
| Giao diện và tài nguyên nhúng; không yêu cầu tài khoản trong app desktop | `desktop/main.jsx`, `desktop/vite.config.js`, `desktop/server.go` |
| Bản nháp IndexedDB, mã hồ sơ cookie, tự lưu | `web/src/toolDraft.js` |
| Nội dung Whiteboard, ảnh, định dạng, màu lưu cục bộ, clipboard và xuất tệp | `web/src/Whiteboard.jsx`, `web/src/whiteboardModel.js` |
| Đồ thị, bố cục, bản nháp và không gian chia khung | `web/src/GraphEditor.jsx`, `web/src/GraphCanvas.jsx`, `web/src/ProblemWorkspace.jsx` |
| localStorage ngôn ngữ/theme/chuyển động | `web/src/language.jsx`, `web/src/ui.jsx`, `web/src/motion.jsx` |
| Hồ sơ WebView2 Portable/Store, đường dẫn ổn định theo package family | `desktop/distribution_windows.go` |
| Loopback, Runtime, mở Store, kiểm tra cập nhật khởi động riêng cho Portable | `desktop/main_windows.go`, `desktop/server.go`, `desktop/update_http.go` |
| HTTPS, User-Agent, manifest, tải/cancel, Ed25519, SHA-256, tệp tạm và rollback | `desktop/updater.go`, `desktop/update_manifest.go`, `desktop/update_replace.go`, `desktop/update_windows.go` |
| Quyền `runFullTrust`, không có camera/microphone/vị trí | `desktop/msix/AppxManifest.xml` |
| Website/CDN và cập nhật phát hành | `.github/workflows/deploy-pages.yml`, `scripts/release-utilities.mjs` |

Không suy luận rằng mọi thành phần đều không thu thập dữ liệu: WebView2,
Windows, SmartScreen và Store chịu chính sách/cấu hình Microsoft; máy chủ và
Cloudflare nhận metadata yêu cầu HTTP. Chính sách nêu riêng các luồng này,
Gmail khi người dùng gửi hỗ trợ, phạm vi nội dung xử lý cục bộ và cách xóa.
Không đặt thời hạn lưu nhật ký nhà cung cấp hoặc cam kết thời hạn trả lời mà
mã nguồn/cấu hình chưa chứng minh.

## Microsoft Store Policies 10.5

Đối chiếu [Microsoft Store Policies, mục 10.5](https://learn.microsoft.com/windows/apps/publish/store-policies#105-personal-information):
trang mô tả dữ liệu truy cập/xử lý, mục đích, lưu trữ và bảo vệ, bên nhận dữ
liệu, cách quản lý/xóa, liên hệ và việc cập nhật chính sách. Có liên kết đến
chính sách Microsoft, tài liệu WebView2, Cloudflare và Google. Chính sách
không thay thế việc khai báo chính xác trong Partner Center và quá trình
kiểm duyệt Store.

## Kiểm tra trước khi đưa lên website

- `npm run build`: tạo `dist/utilities/privacy.html`, tài nguyên chung và
  `_redirects` đúng thứ tự.
- Với build bật `VITE_TURNSTILE_PROTECTION=true`, dùng cửa sổ chưa đăng nhập
  để kiểm tra form CAPTCHA không hiện nhóm liên kết chính sách và URL
  `/utilities/privacy` mở trực tiếp trước khi xác minh CAPTCHA.
- Kiểm tra VI/EN, `?lang=vi/en`, lưu tùy chọn, Dark/Light Mode, chiều rộng
  320–1440 px, và nội dung vẫn đọc được khi tắt JavaScript.
- Kiểm tra network: trang chính sách chỉ yêu cầu tài nguyên cùng origin;
  không gọi API tài khoản, CAPTCHA, cập nhật hay nội dung công cụ.
- Đối chiếu diff để giữ nguyên `desktop/release.json`, mã Software Update,
  quy trình ký/phát hành và workflow deploy.

Khi thay đổi luồng lưu trữ, mạng, SDK hoặc bên cung cấp dịch vụ trong Utilities,
cần đối chiếu lại cả hai ngôn ngữ và ngày cập nhật chính sách.
