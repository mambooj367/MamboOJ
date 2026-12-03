# Giao diện web và Utilities — 03/12/2026

## Bố cục

- Web dùng khung nội dung căn giữa, logo/tài khoản phía trên, menu ngang, nội dung chính và cột thông tin bên phải. Giữ bảng màu tím MamboOJ; chỉ hỗ trợ giao diện tối.
- Menu ngang có thể cuộn trên màn hình nhỏ; cột thông tin chuyển xuống dưới. Trang đề bài và công cụ dùng toàn bộ chiều rộng để giữ không gian làm việc.
- Tìm kiếm ở menu chuyển đến bộ lọc kho bài. Các liên kết hồ sơ, quản trị, trạng thái/điều khiển trình chấm vẫn dùng dữ liệu và quyền hiện có.
- Bỏ liên kết “Ghi công và nguồn” khỏi menu/footer. Giữ trang nguồn và thông tin ghi công trong đề bài.
- Nhãn “Ghi nhớ đăng nhập” nằm cùng hàng với checkbox, hỗ trợ bấm cả nhãn. Không thay đổi cách lưu phiên đăng nhập.

## Utilities 1.1.17

- Thanh đầu cửa sổ cao 52 px; chuyển giữa Whiteboard, Graph Editor và khung chia đôi. Cài đặt cập nhật mở bằng biểu tượng bên phải; menu kế bên chứa ngôn ngữ, Giảm chuyển động và giấy phép.
- Whiteboard: công cụ nổi bên trái, màu/nét bút phía trên, mở/lưu/undo/redo phía dưới và zoom góc phải. Ô nhớ màu mở bằng biểu tượng bảng màu; trong khung chia đôi, nút bảng màu bên trái bật/tắt phần chỉnh màu.
- Công cụ nổi không làm thay đổi kích thước canvas khi chuyển chế độ. Các tùy chọn chữ, bảng, ảnh và lật vùng chọn xuất hiện khi có vùng chọn phù hợp.
- Graph Editor dùng canvas toàn cửa sổ; nút danh sách mở/đóng dữ liệu cạnh. Bảng màu mở khi chọn phần tử và nhấn nút bảng màu.
- Không di chuyển dữ liệu, bản nháp hoặc thay đổi định dạng tệp, khóa cập nhật, danh tính MSIX hay cơ chế cập nhật.

## Kiểm tra

Đã chạy trên Chromium headless với giao diện build thực tế; dữ liệu website trong ảnh kiểm tra là fixture, không phải tài khoản thật.

- Web: 1440, 1024, 850, 768, 570, 390 và 360 px; kiểm tra tràn ngang, menu, cột thông tin, logo, tìm kiếm và checkbox đăng nhập. Kiểm tra tiếng Việt/Anh, trang privacy công khai và loại bỏ thiết lập sáng cũ.
- Utilities: 1440, 1024, 768 và 390 px; canvas giữ nguyên kích thước khi đổi công cụ, vẽ/undo/redo, mở cài đặt và menu ngôn ngữ; kiểm tra khung chia đôi có canvas thực sự lấp đầy chiều cao.
- Kiểm tra zoom và kéo chuột giữa có nội suy; Giảm chuyển động bỏ nội suy. Vẽ 25 nét, undo/redo toàn bộ, lưu/khôi phục bản nháp và kéo đỉnh đồ thị khi không có yêu cầu mạng ra ngoài.
- Kiểm tra lật vùng chọn nhiều đối tượng, undo/redo và lưu/mở lại; hiệu ứng mở/đóng cài đặt, Escape và phục hồi focus.
- `npm run build`, `npm run package:windows`, `go -C desktop test ./...`, `npm run test:db` (30 kiểm tra) và các bộ kiểm tra Node cho branding, MSIX, auth storage, flip và tên miền cũ.
- Windows CI tiếp tục build MSIX, kiểm tra manifest/PRI, icon qua Windows Shell và Go tests trên Windows. Microsoft Store vẫn dùng artifact để gửi qua Partner Center.

Ảnh kiểm tra cục bộ: `build/interface-check/` (không commit). Bản phát hành Portable dùng quy trình ký hiện có trong `docs/UTILITIES-RELEASE.md`.
