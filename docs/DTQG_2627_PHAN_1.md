# Đề chọn ĐTQG 2026-2027 (Phần 1)

Bộ 95 bài thuộc 17 đề thi chọn đội tuyển quốc gia năm học 2026–2027 (phần 1). Sau khi đăng nhập, mở **Kho bài → Đề thi → Đề chọn ĐTQG 2026-2027 (Phần 1)**. Thư mục hiển thị đủ 95 bài theo đúng thứ tự đề (`01A` … `17F`).

Đề trên MamboOJ dùng đầu vào và đầu ra chuẩn; tên tệp gốc (`*.INP` / `*.OUT`) được giữ trong phần mô tả đề. Điểm từng bài lấy theo thang điểm của đề gốc. Mỗi nhóm test tương ứng với một subtask. Trừ bài `11A`, nhóm chỉ được tính điểm khi toàn bộ test trong nhóm đạt.

Ba bài dùng bộ chấm riêng trong `judge/dtqg.py`.

- `DTQG2627_01F` — sai số tuyệt đối tối đa `1e-4`.
- `DTQG2627_03F` — chấp nhận mọi danh sách thao tác tối ưu hợp lệ.
- `DTQG2627_11A` — đầu ra phải có đủ T dòng, mỗi dòng hai số nguyên. Mỗi cột đúng toàn bộ được 50% điểm của test. Điểm của nhóm bằng trọng số nhân với trung bình tỉ lệ đạt trên các test trong nhóm.

## Bộ test lần hai

17 gói chứa 5.562 test cho 359 nhóm. Mỗi nhóm có ít nhất 8 đầu vào khác nhau. Trong đó có 1.746 test mới, bổ sung cho 358 nhóm. Nhóm đầu của `12D` đã có đủ 10 giá trị hợp lệ. Giữ nguyên trọng số và lưu mỗi lần cập nhật thành một phiên bản riêng để bài nộp cũ vẫn tham chiếu đúng dữ liệu.

Bộ sinh và lệnh đối chiếu test mới nằm trong `scripts/dtqg_v2/README.md` ở nhánh riêng `testsets/dtqg-2627-phan-1`. Không nhập tệp chênh lệch hoặc đưa gói ẩn vào bản dựng web.

## Kiểm tra trước khi nhập hoặc cập nhật

Giao diện khôi phục các bảng subtask và công thức của bộ đề đã nhập tại `web/src/dtqgStatement.js`. Các thay đổi khi hiển thị không ghi đè đề gốc trong cơ sở dữ liệu. Khi thay nguồn đề, đối chiếu lại các phần hiệu đính với ví dụ và dữ liệu chấm. Ở `01D`, đồi cao bằng đồi đặt trạm vẫn nhìn thấy được nhưng sẽ chắn các đồi phía sau. Ở `03E`, viên bi nằm trên hố biến mất ngay từ đầu. Kiểm tra cả định dạng đầu vào của `09C`, điều kiện đổi hai ký tự kề nhau của `10B` và giới hạn của `12A`.

Chạy tại thư mục gốc của kho với Python 3.10 trở lên, NumPy và các gói Node của dự án. Chỉ công cụ kiểm tra ngoại tuyến cần NumPy. Lệnh dưới đây dùng nhánh test riêng đã tải về.

```sh
DTQG_PACKS=git node --test tests/dtqg-statement.test.mjs
python3 -m unittest discover -s tests -p 'test_dtqg*.py'
python3 scripts/audit_dtqg.py
```

Có thể thay `git` bằng đường dẫn thư mục chứa 17 gói và truyền đường dẫn đó cho Python qua `--folder`. Để chạy riêng một số bài, dùng `python3 scripts/audit_dtqg.py 03A 10B`.

Mỗi dòng kết quả JSON tương ứng với một bài. Trường `verified` đếm số test và ví dụ có đối chiếu kết quả độc lập. Trường trống nghĩa là mới kiểm tra cấu trúc và một số điều kiện đầu vào. `errors` ghi lỗi cấu trúc, đáp án hoặc bộ chấm. Xem cả `notes` và `suggested_moves` để phát hiện đầu vào lặp, sai nhóm và phương án chuyển nhóm. Các cảnh báo này không làm lệnh trả mã lỗi. `rejected_wrong_solutions` đếm số test phát hiện từng cách giải sai đã thử. Không có thao tác ghi vào gói hay cơ sở dữ liệu.

## Cập nhật Judge Worker

Sao chép `judge/dtqg.py` và `judge/sandbox.py` mới lên máy chấm rồi khởi động lại worker. Worker phải hỗ trợ dữ liệu test nén (`_gzip_input_v1`, đã có từ migration 029). Các bài có test lớn được nén tự động ở dạng `gzip-base64`.

Cần chạy migration 019 trở lên, `db/047_dtqg_contest.sql` và `db/048_dtqg_import_timeout.sql`. Migration 047 nâng giới hạn kỳ thi lên 150 bài, thêm hàm `mambo_sync_dtqg_contest` và tạo/cập nhật kỳ thi **Đề Chọn ĐTQG 26 - 27 (Phần I)** với đủ 95 bài nếu các bài đã được nhập. Migration 048 nâng `statement_timeout` cho các RPC nhập bài để dữ liệu test lớn (như `06E`, `06F`) không bị hủy giữa chừng.

## Nhập bộ đề và kỳ thi tổng hợp

1. Tải các gói `.json.gz` từ nhánh `testsets/dtqg-2627-phan-1` của kho Git riêng MamboOJ (`db/imports/DTQG2627-Phan-1-01.json.gz` … `DTQG2627-Phan-1-17.json.gz`, mỗi đề một gói). [Thư mục gói test](https://github.com/mambooj367/MamboOJ/tree/testsets/dtqg-2627-phan-1/db/imports)
2. Mở **Quản trị → Bài tập → Nhập bộ đề Đề chọn ĐTQG 2026-2027 (Phần 1)**.
3. Chọn toàn bộ 17 gói (có thể chọn nhiều tệp cùng lúc) rồi bấm **Nhập và công bố**. Có thể nhập lại nếu bị gián đoạn; bài đã có sẽ được cập nhật bộ test. Khi đủ 95 bài, hệ thống tự đồng bộ kỳ thi **Đề Chọn ĐTQG 26 - 27 (Phần I)** (thể thức IOI, mở ngay và kéo dài 10 năm). Nếu chỉ thiếu vài bài, có thể chọn riêng gói chứa bài thiếu (ví dụ `DTQG2627-Phan-1-06.json.gz`) để nhập bổ sung; giao diện hiển thị tiến độ `ĐTQG x/95`.
4. Nếu đã nhập bài trước khi chạy migration 047 hoặc muốn đồng bộ lại, sau khi chạy migration mở **Quản trị → Kỳ thi** và bấm **Đồng bộ kỳ thi ĐTQG**. Trong SQL Editor (không có phiên admin), có thể chạy `select mambo_private.sync_dtqg_contest();` với điều kiện đã đủ 95 bài.

## Cấu trúc gói

Mỗi gói dùng định dạng `mambo-dtqg-2627-1` và chứa các bài của một đề:

| Gói | Đề | Số bài |
| --- | --- | ---: |
| 01 | ĐTQG Đồng Tháp | 6 |
| 02 | ĐTQG Lạng Sơn | 6 |
| 03 | ĐTQG An Giang | 6 |
| 04 | ĐTQG Hà Tĩnh | 6 |
| 05 | ĐTQG Cần Thơ | 3 |
| 06 | PTNK | 6 |
| 07 | ĐTQG Hưng Yên | 3 |
| 08 | ĐTQG Thanh Hóa | 6 |
| 09 | ĐTQG Đồng Nai | 6 |
| 10 | ĐTQG ĐH Vinh | 8 |
| 11 | ĐTQG Sơn La | 6 |
| 12 | ĐTQG Vĩnh Long | 6 |
| 13 | ĐTQG Quảng Ninh | 6 |
| 14 | ĐTQG Lâm Đồng | 3 |
| 15 | ĐTQG Nghệ An | 6 |
| 16 | ĐTQG Bắc Ninh | 6 |
| 17 | ĐTQG Quảng Ngãi | 6 |

Tổng cộng 95 bài. Mã bài có dạng `DTQG2627_<mã đề>`, ví dụ `DTQG2627_01A`.
