# Phát hành MamboOJ Utilities cho Windows

Ứng dụng portable dùng phiên bản ổn định dạng `MAJOR.MINOR.PATCH` trong `desktop/release.json`. Ứng dụng đọc manifest từ `https://mambooj.io.vn/updates/latest.json` và tải file theo phiên bản từ `/updates/<version>/MamboOJ-Utilities-win-x64.exe`. GitHub có thể là repo private vì ứng dụng chỉ truy cập máy chủ công khai của MamboOJ.

## Chuẩn bị lần đầu

1. Cài Node.js 22 và phiên bản Go trong `desktop/go.mod`. Chạy `npm ci`.
2. Tạo cặp khóa Ed25519 trong một thư mục mới **bên ngoài repo**. Thay đường dẫn ví dụ bằng thư mục riêng do bạn quản lý.

   ```sh
   node scripts/release-utilities.mjs keygen /duong-dan-rieng/mambo-release-key
   ```

3. Trong GitHub, mở **Settings → Secrets and variables → Actions**. Thêm nội dung `public.base64` vào **Variables** với tên `MAMBO_UPDATE_PUBLIC_KEY`. Thêm nội dung `private.base64` vào **Secrets** với tên `MAMBO_UPDATE_SIGNING_KEY`. Chép riêng nội dung Base64 của từng tệp. Giữ bản sao private key ở nơi riêng, ngoài repo và ngoài thư mục build. Cùng một khóa công khai phải được giữ trong các bản portable đang dùng để xác minh bản kế tiếp.
4. Chỉ cấu hình khóa production khi sẵn sàng chạy lần phát hành đầu. Sau khi đặt public key, một lần chạy deploy web thông thường sẽ tìm manifest đã ký trên tên miền chính thức và dừng nếu chưa có. Lần phát hành đầu bật cả **release_utilities** và **first_utility_release** để khởi tạo manifest.
5. Người dùng đang chạy EXE từ trước khi có Software Update cần tải bản đã ký đầu tiên từ mục **Tiện ích** và mở file mới một lần. EXE cục bộ được build khi thiếu public key vẫn dùng offline, nhưng mục cập nhật sẽ báo thiếu cấu hình.

## Kiểm tra trước khi phát hành

1. Tăng phiên bản trong `desktop/release.json` và ghi changelog cho cả `vi` và `en`.
2. Chạy build và test.

   ```sh
   npm run test:db
   deno test --no-lock --node-modules-dir=none --allow-env tests/auth-edge.test.ts
   npm run build
   npm run package:windows
   go -C desktop test -race ./...
   ```

3. Để thử ký cục bộ, dùng **khóa kiểm thử**. Ví dụ với PowerShell, sau khi đã tạo bộ khóa kiểm thử ở `$keyFolder`:

   ```powershell
   $env:MAMBO_UPDATE_PUBLIC_KEY = (Get-Content (Join-Path $keyFolder "public.base64") -Raw).Trim()
   npm run package:windows
   $env:MAMBO_UPDATE_SIGNING_KEY = (Get-Content (Join-Path $keyFolder "private.base64") -Raw).Trim()
   node scripts/release-utilities.mjs sign
   Remove-Item Env:MAMBO_UPDATE_SIGNING_KEY
   ```

   Lệnh `sign` tạo tệp trong `dist` và không deploy. Bản build kiểm thử chỉ tin khóa kiểm thử. Dùng bản build với khóa production để phát hành thật.

4. Trên Windows, thử bản portable trong thư mục bạn có quyền ghi. Giữ sẵn một bản EXE trước đó và một bản nháp Whiteboard. Sau khi có hai phiên bản đã ký liên tiếp trên nguồn chính thức, thử từ bản cũ. Kiểm tra trạng thái, thông tin tải xuống, hủy, từ chối hộp thoại cài đặt, rồi chấp nhận ở lần sau. Xác nhận ứng dụng mở lại đúng phiên bản và bản nháp còn nguyên. Ngắt mạng để thử mở và sử dụng Whiteboard hoặc Graph Editor khi offline. Kiểm thử mã tự động bao gồm manifest sai chữ ký, tệp sai checksum và khôi phục khi bản mới không báo sẵn sàng.

## Phát hành sau khi được phép

1. Đưa thay đổi nguồn và phiên bản vào `main` theo quy trình của dự án. Vào **Actions → Deploy MamboOJ → Run workflow**, chọn `main` và bật **release_utilities**. Giữ **first_utility_release** tắt sau lần đầu.
2. Workflow build EXE với public key, kiểm tra phiên bản mới cao hơn bản đã công bố, ký SHA-256 của EXE và ký manifest bằng Ed25519. Private key chỉ có trong bước ký. Sau khi toàn bộ kiểm tra đạt, workflow triển khai web, EXE và manifest trong cùng bản Cloudflare Pages.
3. Kiểm tra `https://mambooj.io.vn/updates/latest.json`, tải file từ mục **Tiện ích**, rồi thử **Cài đặt → Cập nhật phần mềm** trên bản cũ. Lần deploy web thông thường giữ nguyên bản desktop đã ký bằng cách lấy và xác minh manifest cùng EXE đang công bố. Muốn đổi EXE chính thức, tăng phiên bản và chạy lại workflow phát hành. Giữ cấu hình public key trong GitHub Actions để các lần deploy web tiếp theo giữ được bản đã ký.
4. Nếu có lỗi khẩn cấp sau phát hành, sửa và phát hành phiên bản cao hơn. Ứng dụng từ chối cài phiên bản bằng hoặc thấp hơn bản hiện tại. Cơ chế tự khôi phục chỉ dùng EXE cũ đã sao lưu trong đúng lần cập nhật cục bộ.

## Cách khôi phục và bảo vệ dữ liệu

Sau khi bạn xác nhận, trình cài đặt đi kèm chờ EXE đang chạy thoát rồi thay tệp trong cùng thư mục. Trình cài đặt giữ `previous.exe` trong thư mục con `.mambo-utilities-update-...` và đợi bản mới báo giao diện đã sẵn sàng. Nếu Windows chặn lúc mở hoặc bản mới khởi động thất bại, trình cài đặt khôi phục EXE trước đó và mở lại. Nếu không thể tự thay tệp, hộp thoại sẽ báo đường dẫn tới bản sao để bạn khôi phục thủ công. Có thể dọn các thư mục cập nhật cũ sau khi đã kiểm tra bản mới hoạt động và giữ lại bản sao gần nhất.

Bản cập nhật chỉ thay EXE. WebView2 tiếp tục dùng thư mục cấu hình MamboOJ Utilities hiện có. Tên thư mục, origin lưu dữ liệu và định dạng bản nháp cần được giữ tương thích khi cập nhật. Cập nhật cần quyền ghi vào thư mục đặt EXE và không tự nâng quyền Administrator. Tệp tải về giữ đánh dấu nguồn Internet trên ổ hỗ trợ luồng dữ liệu, và trình cài đặt mở qua Windows Shell. Chữ ký Ed25519 của MamboOJ dùng để xác minh cập nhật. Quyết định của SmartScreen và Defender vẫn do Windows xử lý.
