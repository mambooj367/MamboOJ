# Nguồn tài nguyên MamboOJ

Trang `/#/credits` ghi công cho hình ảnh, đề bài, font và thư viện. Bảng dưới đây ghi các tệp đã đối chiếu và thông tin còn thiếu.

| Tài nguyên | Nguồn đối chiếu | Thông tin cần bổ sung |
| --- | --- | --- |
| `branding/masters/header.png`, `icon.png` | Hai PNG do chủ dự án tự thiết kế, cung cấp trong `Downloads.rar` ngày 02/12/2026 | Giữ nguyên file gốc; xem `branding/README.md` |
| Favicon, `desktop/resources/app.ico`, tài nguyên MSIX và Store listing | Sinh từ hai master bằng `scripts/generate-branding.py` | Không vẽ lại hoặc đổi màu |
| `mambo-orz-track.webp` | Bản chuyển đổi từ ảnh `mambo-san-chay-hoang-hon.png` tạo cho dự án | Nguồn tham chiếu nếu có sử dụng tài nguyên của bên thứ ba |
| `stickers/chibi.png`, `meme.png`, `pose.png` | Trùng tệp xuất từ ChatGPT trong gói ảnh được cung cấp | Nguồn hình mẫu nếu có |
| `mambo-purple-sunset.png` | Trùng ảnh `Amber-Eyed Heroine at Purple Sunset.png` trong gói được cung cấp | Tác giả hoặc công cụ tạo ảnh, điều khoản sử dụng |
| `track-trophy.webp`, `mark.svg` | Có từ commit Beta `8eb3c3d` | Tác giả và điều khoản sử dụng |
| Chân dung Orz trong `db/016_banner_ranks.sql` và `db/017_orz_banner_portraits.sql` | Repo lưu bản WebP dùng cho banner | Tệp nguồn, tác giả và điều khoản sử dụng |
| Inter và Barlow Condensed | Văn bản giấy phép SIL OFL 1.1 đi kèm trong `web/public/assets/fonts/` | |

## Bộ đề

- **MBO001–MBO024** ghi tác giả Mambo367 trong catalog. Khi trường nguồn để trống, trang đề ghi nguồn MamboOJ dựa trên mã bài và tác giả.
- **CSES** có 400 đề trong catalog tĩnh và 89 bài trong gói nhập chấm. README của nguồn thu thập ghi CC BY-SA 4.0 cho văn bản đề. Cần đối chiếu điều khoản gốc và quyền phân phối dữ liệu chấm, hình minh họa. [Nguồn và phiên bản đã nhập](CSES.md#dữ-liệu)
- **Trại đông Đà Lạt 2026** gồm các nhóm Thái, Đông, Thuận và NDung. Nhóm Thái được đối chiếu với `26NOV_TDDL.pdf`. Nhóm Đông có gói 29 PDF và liên kết đề trên HNOJ ở một số bài. Nhóm Thuận được đối chiếu với `TDDL26_Thuan.pdf`. Nhóm NDung hiện ghi tên sự kiện, cần bổ sung nguồn phát hành chính thức. Cần xác nhận quyền sử dụng đề và test cho các nhóm này.

Có 24 tham chiếu hình trong các bản đề CSES song ngữ, tương ứng 9 tên tệp và 12 bài. Các tên tương đối này chưa có tệp tương ứng trong `web/public/`. Bản đề gốc được liên kết trên trang của từng bài.

`CSES1071`, `CSES1625`, `CSES2413`, `CSES2415`, `CSES2418`, `CSES2419`, `CSES2423`, `CSES3111`, `CSES3194`, `CSES3195`, `CSES3306`, `CSES3307`.
