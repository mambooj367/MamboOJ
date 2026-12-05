# MamboOJ Utilities cho Linux

Bản x64 dành cho Ubuntu 24.04 Desktop. Gói có Whiteboard, Graph Editor và không gian làm việc chia đôi. Ứng dụng dùng WebKitGTK 4.1 của hệ thống và hoạt động ngoại tuyến sau khi cài thư viện.

Tải `MamboOJ-Utilities-linux-x64.tar.gz` từ trang Tiện ích. Trong thư mục tải về, chạy:

```sh
sudo apt install libwebkit2gtk-4.1-0
tar -xzf MamboOJ-Utilities-linux-x64.tar.gz
./MamboOJ-Utilities-linux-x64/mambooj-utilities
```

Lệnh cài thư viện chỉ cần chạy nếu máy chưa có WebKitGTK. Mở ứng dụng từ phiên desktop bằng tài khoản thường. Có thể kiểm tra gói bằng `sha256sum -c MamboOJ-Utilities-linux-x64.tar.gz.sha256` sau khi tải cả tệp SHA-256 từ trang Tiện ích.

## Cập nhật và bản nháp

Trong hộp Cập nhật phần mềm, **Tải bản Linux mới nhất** mở trang Tiện ích trong trình duyệt. Đóng ứng dụng trước khi thay thư mục đã giải nén bằng bản mới.

Bản nháp, cookie và tùy chọn nằm trong `${XDG_DATA_HOME:-~/.local/share}/mambooj-utilities/webkit`. Bộ nhớ đệm nằm trong `${XDG_CACHE_HOME:-~/.cache}/mambooj-utilities/webkit`. Hai đường dẫn này độc lập với thư mục giải nén, nên bản nháp được giữ lại khi thay gói tải xuống.

## Build và phát hành

Với Node.js, Go và các gói `build-essential` và `libwebkit2gtk-4.1-dev` trên Ubuntu 24.04 x64, chạy `npm ci` rồi `npm run package:linux`. Gói và SHA-256 nằm trong `dist/downloads/`. Phần giao diện chỉ truy cập cổng cục bộ `127.0.0.1:38948`.

Workflow **Build MamboOJ Utilities Linux** build, kiểm tra và chạy bản giải nén trong Xvfb. Khi version tăng trên `main`, **Deploy MamboOJ** đưa gói mới đã kiểm tra lên cùng website và Windows Portable. Các lần deploy web thông thường giữ lại chính gói Linux đã phát hành và xác minh SHA-256.
