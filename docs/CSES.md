# Đăng các bài CSES trên MamboOJ

Thư mục CSES chia 400 đề thành 18 nhóm và hiển thị đề tiếng Việt hoặc tiếng Anh ngay trên MamboOJ. Bài có bộ test đã công bố trong Supabase dùng luồng nộp bài và judge của MamboOJ. Trang đề còn lại ghi **Chưa mở nộp**.

1. Chạy [019_problem_rating_cses.sql](../db/019_problem_rating_cses.sql) rồi [020_cses_import.sql](../db/020_cses_import.sql) trong Supabase SQL Editor. Có thể chạy lại hai file này.
2. Tải [mambo-cses-tests.json.gz](../db/imports/mambo-cses-tests.json.gz) từ kho Git riêng. Giữ nguyên đuôi `.gz`.
3. Đăng nhập bằng tài khoản quản trị viên và vào **Quản trị → Bài tập → Nhập bộ đề CSES**. Chọn gói trên và bấm **Nhập và công bố**. Gói có 89 bài. Có thể nhập lại nếu kết nối gián đoạn. Các bài đã có sẽ được bỏ qua theo mã bài hoặc mã CSES.
4. Trong thư mục CSES, mở **Thuật toán kỳ lạ** (`CSES1068`) và nộp một bài để kiểm tra judge.

Gói giữ trọn các bộ input/output đã chọn và giới hạn thời gian của nguồn, với giới hạn bộ nhớ 256 MiB để phù hợp worker MamboOJ hiện tại. 87 bài cần checker riêng hoặc interactor, 223 bài có input/output vượt 512 KiB và một bài vượt giới hạn 64 test. Rating trong một số bài nhập môn là ước lượng của MamboOJ theo thang Codeforces.

## Bài có checker riêng

Worker hỗ trợ 81 bài CSES có nhiều đáp án hợp lệ, yêu cầu so sánh số thực hoặc cho phép thay đổi thứ tự đầu ra. Gói mã checker có kèm giấy phép và header Testlib. [Nguồn mã checker](https://github.com/ntanthedev/CSES-Problems-set/tree/dbc77ad8d2f7438379c46975f9ecc9dcb069c251)

Sau khi cập nhật worker và thấy `SELFTEST CSES1070 isolated output checker OK`, có thể tạo gói nhập gồm các bài có checker và bộ test vừa giới hạn hiện tại.

```bash
python3 scripts/import_cses.py /duong/dan/toi/CSES-Problems-set /thu-muc-trong --memory-limit 256 --include-special-checkers
```

Dùng `report.json` để kiểm tra bài nào đã sẵn sàng và bài nào còn vượt giới hạn dữ liệu. Sáu bài tương tác CSES cần interactor riêng. [Cập nhật worker](WORKER.md#cập-nhật-checker-trên-máy-chấm)

## Dữ liệu

- MamboOJ định dạng lại nội dung từ bộ sưu tập của ntanthedev, gồm bản dịch tiếng Việt. Từng bài dẫn tới đề gốc trên CSES. [CSES Problem Set](https://cses.fi/problemset/) · [Bộ sưu tập tại commit đã nhập](https://github.com/ntanthedev/CSES-Problems-set/tree/dbc77ad8d2f7438379c46975f9ecc9dcb069c251)
- README của bộ sưu tập ghi CC BY-SA 4.0 cho văn bản đề. Điều khoản từ CSES gốc và quyền sử dụng dữ liệu chấm, hình minh họa cần xác nhận riêng. MamboOJ hoạt động phi thương mại. [README tại commit đã nhập](https://github.com/ntanthedev/CSES-Problems-set/blob/dbc77ad8d2f7438379c46975f9ecc9dcb069c251/README.MD)
- Gói test nằm ngoài `web/`. Supabase lưu các case trong `mambo_private.testsets` để worker nhận và chấm theo từng phiên bản đề.
- Tạo lại gói với `python3 scripts/import_cses.py /duong/dan/toi/CSES-Problems-set /thu-muc-trong --memory-limit 256 --write-statements`. Lệnh tạo cả bộ SQL chia lô cho SQL Editor và báo cáo `report.json`.
