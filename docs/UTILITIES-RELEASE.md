# Phát hành MamboOJ Utilities cho Windows

Ứng dụng portable dùng phiên bản ổn định dạng `MAJOR.MINOR.PATCH` trong `desktop/release.json`. Ứng dụng đọc manifest từ `https://mambooj.io.vn/updates/latest.json` và tải file theo phiên bản từ `/updates/<version>/MamboOJ-Utilities-win-x64.exe`. GitHub có thể là repo private vì ứng dụng chỉ truy cập máy chủ công khai của MamboOJ.

## Chuẩn bị lần đầu

1. Cài Node.js 22 và phiên bản Go trong `desktop/go.mod`. Chạy `npm ci`.
2. Tạo cặp khóa Ed25519 trong một thư mục mới **bên ngoài repo**. Thay đường dẫn ví dụ bằng thư mục riêng do bạn quản lý.

   ```sh
   node scripts/release-utilities.mjs keygen /duong-dan-rieng/mambo-release-key
   ```

3. Trong GitHub, mở **Settings → Secrets and variables → Actions**. Thêm nội dung `public.base64` vào **Variables** với tên `MAMBO_UPDATE_PUBLIC_KEY`. Thêm nội dung `private.base64` vào **Secrets** với tên `MAMBO_UPDATE_SIGNING_KEY`. Chép riêng nội dung Base64 của từng tệp. Giữ bản sao private key ở nơi riêng, ngoài repo và ngoài thư mục build. Cùng một khóa công khai phải được giữ trong các bản portable đang dùng để xác minh bản kế tiếp.
4. Quy trình trên `main` dùng nguồn phát hành đã có ở `mambooj.io.vn`. Khi thiết lập một môi trường mới, người quản trị cần khởi tạo nguồn phát hành trước. Lệnh `release --first-release` của script ký có thể tạo manifest khởi tạo sau khi đã build EXE với public key tương ứng.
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

1. Merge thay đổi đã duyệt cùng version mới trong `desktop/release.json` vào `main`. Hai workflow **Deploy MamboOJ** và **Build MamboOJ Utilities MSIX** dùng cùng SHA của lần push. Chúng chỉ mở luồng phát hành khi version lớn hơn bản trước và mọi version đã xuất hiện trên lịch sử `main` của lần push đó.
2. Deploy build EXE với public key, kiểm tra version so với manifest đang công bố rồi ký SHA-256 của EXE và manifest bằng Ed25519. Khóa ký production chỉ có trong bước ký. Gói Linux đi qua quy trình build và chạy thử hiện có. Web, EXE, manifest và gói Linux được đưa lên cùng bản Cloudflare Pages.
3. Kiểm tra `https://mambooj.io.vn/updates/latest.json`, tải từ **Tiện ích**, rồi thử **Cài đặt → Cập nhật phần mềm** trên bản Portable cũ. Các lần deploy web khi version không đổi lấy lại EXE, manifest và gói Linux đang công bố sau khi đối chiếu checksum. **Run workflow** trong Deploy chỉ triển khai lại website với các gói đang công bố.
4. Nếu có lỗi khẩn cấp sau phát hành, sửa và phát hành phiên bản cao hơn. Ứng dụng từ chối cài phiên bản bằng hoặc thấp hơn bản hiện tại. Cơ chế tự khôi phục chỉ dùng EXE cũ đã sao lưu trong đúng lần cập nhật cục bộ.

Để chạy thử cả Portable, Linux, Cloudflare staging và bàn giao MSIX cho MAMBO, dùng **Test Store Runner → Run workflow → main**, rồi bật **full_dry_run**. Xem cách đọc kết quả và xử lý lỗi trong [quy trình Store](UTILITIES-STORE-CI.md).

## Cách khôi phục và bảo vệ dữ liệu

Sau khi bạn xác nhận, trình cài đặt đi kèm chờ EXE đang chạy thoát rồi thay tệp trong cùng thư mục. Trình cài đặt giữ `previous.exe` trong thư mục con `.mambo-utilities-update-...` và đợi bản mới báo giao diện đã sẵn sàng. Nếu Windows chặn lúc mở hoặc bản mới khởi động thất bại, trình cài đặt khôi phục EXE trước đó và mở lại. Nếu không thể tự thay tệp, hộp thoại sẽ báo đường dẫn tới bản sao để bạn khôi phục thủ công. Có thể dọn các thư mục cập nhật cũ sau khi đã kiểm tra bản mới hoạt động và giữ lại bản sao gần nhất.

Bản cập nhật chỉ thay EXE. WebView2 tiếp tục dùng thư mục cấu hình MamboOJ Utilities hiện có. Tên thư mục, origin lưu dữ liệu và định dạng bản nháp cần được giữ tương thích khi cập nhật. Cập nhật cần quyền ghi vào thư mục đặt EXE và không tự nâng quyền Administrator. Tệp tải về giữ đánh dấu nguồn Internet trên ổ hỗ trợ luồng dữ liệu, và trình cài đặt mở qua Windows Shell. Chữ ký Ed25519 của MamboOJ dùng để xác minh cập nhật. Quyết định của SmartScreen và Defender vẫn do Windows xử lý.
