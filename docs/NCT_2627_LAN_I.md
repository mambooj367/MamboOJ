# NCT - 2627 - Lần I

Bộ luyện tập ghi nguồn đề thi chọn đội tuyển cấp trường môn Tin học, lần I năm học 2026–2027, Trường THPT Chuyên Nguyễn Chí Thanh, Lâm Đồng. Sau khi đăng nhập, mở **Kho bài → Đề thi → Chọn Đội Tuyển Cấp Trường → NCT - 2627 - Lần I**.

Bộ đề dành cho quản trị viên và tài khoản đã duyệt có rank **Orz**. Quản trị viên có thể gán rank trong **Quản trị → Thành viên → Rank banner**.

| Thứ tự | Bài | Điểm trong đề | Số test từng nhóm | Tỉ trọng từng nhóm |
| ---: | --- | ---: | --- | --- |
| 1 | BTSTR · Chuỗi đẹp | 6 | 35 / 15 | 70% / 30% |
| 2 | VANCHUYEN · Vận chuyển hàng | 5 | 5 / 10 / 15 / 20 | 10% / 20% / 30% / 40% |
| 3 | MATRAN · Ma trận | 5 | 15 / 20 / 15 | 30% / 40% / 30% |
| 4 | TPTMDT · Thành phố trên một đường thẳng | 4 | 10 / 10 / 10 / 10 / 10 | 20% mỗi nhóm |

Worker chạy hết các test sau khi bài biên dịch thành công, kể cả khi một test đã sai hoặc hết giờ. Mỗi test đạt nhận một phần bằng nhau trong điểm của nhóm. Bốn bài hiện có 50 test mỗi bài, tương ứng 2 điểm mỗi test trên thang 100.

Đề trên MamboOJ dùng đầu vào và đầu ra chuẩn, đồng thời ghi lại tên tệp của đề gốc. Bản chấm trên MamboOJ đặt giới hạn bộ nhớ 256 MiB và thời gian lần lượt là 1,5 giây, 3 giây, 4 giây và 5 giây.

## Nhập bộ đề

1. Chạy migration 029 và 030 theo thứ tự trong Supabase SQL Editor. [029_exam_test_inputs.sql](../db/029_exam_test_inputs.sql) · [030_nct_orz_access.sql](../db/030_nct_orz_access.sql)
2. Cập nhật Judge Worker và khởi động lại. Worker cũ bỏ qua các bài nộp có test nén cho đến khi worker mới nhận chấm. [Cập nhật worker](WORKER.md#cập-nhật-checker-trên-máy-chấm)
3. Tải gói `.json.gz` trong kho Git riêng. Mở **Quản trị → Bài tập → Nhập bộ đề NCT - 2627 - Lần I**, chọn gói rồi bấm **Nhập và công bố**. Có thể nhập lại nếu bị gián đoạn. Các bài đã có được giữ nguyên. [Tải gói NCT](https://github.com/mambooj367/MamboOJ/blob/testsets/nct-2627-lan-i/db/imports/NCT-2627-Lan-I.json.gz)
