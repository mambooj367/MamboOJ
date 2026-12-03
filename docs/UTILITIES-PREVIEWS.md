# Trang tải Utilities

Web `/\#/tools` và các liên kết cũ `/\#/tools/whiteboard`, `/\#/tools/graph`, `/\#/tools/workspace` hiển thị trang giới thiệu/tải Windows. Công cụ nhúng trong đề bài cũng được loại khỏi bản web. Bản desktop vẫn sử dụng Whiteboard, Graph Editor và khung chia đôi như trước. Dữ liệu bản nháp web cũ không bị xóa.

Ảnh trong `web/public/utilities-previews/` là ảnh chụp giao diện desktop thực tế với tài liệu minh họa cục bộ. Script `scripts/capture-utilities-previews.mjs` chụp ba chế độ, không gọi dịch vụ bên ngoài và không dùng dữ liệu người dùng.

Workflow Deploy MamboOJ tự chạy script sau khi build desktop, xuất ảnh vào `dist/utilities-previews` trước khi deploy. Vì vậy các lần cập nhật tiếp theo tự có ảnh chụp mới. Bước capture lỗi sẽ dừng deploy.

Chạy thủ công: cài playwright-core vào thư mục tạm, đặt `MAMBO_PLAYWRIGHT_MODULE` trỏ tới `index.mjs`, `MAMBO_CHROME` trỏ tới Chrome/Chromium; chạy `npm run build:desktop` rồi `node scripts/capture-utilities-previews.mjs`. Không cần thêm dependency vào ứng dụng hay đóng gói trình duyệt trong EXE.
