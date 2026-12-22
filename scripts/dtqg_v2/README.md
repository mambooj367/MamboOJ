# Tạo lại test ĐTQG 2026–2027 phần I

Các gói trong nhánh riêng này dùng cho quản trị và máy chấm. Không đưa gói, bộ sinh hoặc các tệp tạm vào bản build web. Lệnh dưới dùng Python 3.11 và NumPy tại thư mục gốc của nhánh, có lịch sử chứa commit `4f99c47bde58709b0bc83557d0bc954731f86f66`.

```sh
export PYTHONPATH=scripts
out=$(mktemp -d)
python3 scripts/dtqg_v2/build.py "$out"
python3 scripts/audit_dtqg.py --folder "$out"
python3 scripts/dtqg_v2/runchecks.py "$out"
```

Bộ sinh dùng hạt giống cố định theo bài, nhóm và lượt. Giữ lại các bộ lớn, chuyển test sai nhóm, bỏ đầu vào trùng theo token và ưu tiên thay thế ví dụ ngắn khi đủ 64 test. Nhóm 1 của 12D vốn đã phủ đủ 10 đầu vào hợp lệ. Chỉ nhập 17 tệp `.json.gz` sau khi kiểm tra. Tệp `???.json` mô tả chênh lệch với bộ gốc, chứa cả dữ liệu ẩn.

`audit_dtqg.py` kiểm tra hình dạng, ràng buộc nhóm, checker và đối chiếu đáp án của 35 bài. `runchecks.py` kiểm tra thêm test mới sinh và ví dụ cho 60 bài còn lại. Các lời giải nhỏ trong `crosscheck.py` dùng vét cạn hoặc giả thiết về cấu trúc được tạo, chỉ dùng trong phạm vi này. Không chạy chúng trên đầu vào tùy ý.
