# Chuẩn bị bản cập nhật Microsoft Store

MamboOJ Utilities có Product ID **9P2G1TVC1ZPX**. Khi `desktop/release.json` tăng version trên `main`, **Deploy MamboOJ** build EXE Portable, gói Linux và website, còn **Build MamboOJ Utilities MSIX** đóng gói MSIX từ cùng commit. Hai workflow hoạt động độc lập. Job Store vẫn có thể chờ MAMBO hoặc báo lỗi trong khi web và Portable tiếp tục triển khai.

## Cấu hình MAMBO

- Runner **MAMBO** của `mambooj367/MamboOJ` dùng các label `self-hosted`, `Windows`, `X64`. Job xác minh tên runner trước khi checkout. Nếu có thêm runner dùng cùng label, gán label riêng cho MAMBO rồi cập nhật `runs-on` của hai job tương ứng.
- Tài khoản Windows chạy runner cần có quyền đọc và ghi trong `C:\Dat\StoreUploader`. Job tự tạo thư mục này nếu còn thiếu và có quyền. Module [UtilitiesStore.psm1](../scripts/store/UtilitiesStore.psm1) dùng PowerShell và .NET có sẵn để kiểm tra và chép gói.
- Các job dùng MAMBO chỉ được gọi từ workflow trên `main`. Pull request build MSIX và kiểm tra module trên runner do GitHub quản lý. Quyền ghi lên `main` và sửa workflow trong repo private phải dành cho người tin cậy. Nếu dùng runner group giới hạn workflow, cho phép hai workflow trên `main` là `build-utilities-msix.yml` và `test-store-runner.yml`, đồng thời duyệt thay đổi workflow trước khi merge.
- Bước chuẩn bị chỉ dùng quyền GitHub Actions để tải artifact. Microsoft Store chưa được kết nối và chưa có bước upload hay submit tự động. Khi có phương thức được Microsoft hỗ trợ, có thể bổ sung bước phát hành riêng đọc hồ sơ chuẩn bị của module. Giữ thông tin xác thực ngoài repository.

## Kiểm thử mà không phát hành

1. Vào **Actions → Test Store Runner → Run workflow**, chọn nhánh **main** và bật **full_dry_run**. Để trống tùy chọn này nếu chỉ cần kiểm tra kết nối runner và thư mục StoreUploader.
2. Dry run dùng version hiện tại để build EXE, Linux và MSIX. Khóa Ed25519 dùng một lần được tạo trong thư mục tạm trên runner do GitHub quản lý. Job tạo và kiểm tra file staging của website, sau đó kết thúc trước bước Cloudflare.
3. Job Store lấy **artifact ID** do job MSIX của chính lần chạy đó tạo. Nó đối chiếu SHA-256 do job build xuất ra với tệp checksum và dữ liệu MSIX, rồi đọc `AppxManifest.xml` ngay trong gói. Tên **MamboOJ.MamboOJUtilities**, Publisher **CN=BC27F56D-AC7D-47CB-8316-EAC4B2031834**, kiến trúc **x64** và version **X.Y.Z.0** phải khớp. Product ID là thông tin định tuyến của Partner Center, được ghi trong hồ sơ bàn giao vì manifest MSIX không chứa Store Product ID.
4. Kết quả nằm tại `C:\Dat\StoreUploader\dry-runs\<run-id>\9P2G1TVC1ZPX\<X.Y.Z.0>`. Kiểm tra `MamboOJ-Utilities-win-x64.msix`, `SHA256SUMS.txt` và `preparation.json` có `dryRun: true`. Job gọi bước chuẩn bị lần hai để xác nhận kết quả `already-prepared`. Mỗi lần chạy mới có thư mục riêng.

## Khi tăng version

Sau khi merge version mới, mở hai lần chạy tương ứng trong **Actions**. Gói đã kiểm tra được đặt vào `C:\Dat\StoreUploader\prepared\9P2G1TVC1ZPX\<X.Y.Z.0>`. `preparation.json` ghi commit, ID workflow run, ID artifact, version và checksum để đối chiếu trước khi gửi xét duyệt thủ công trong Partner Center.

Module chỉ công bố thư mục sau khi chép xong và kiểm tra lại checksum. Khi chạy lại cùng commit và version, module kiểm tra bản đã chuẩn bị và trả về `already-prepared`. Gói cũ hơn version đã chuẩn bị nhận trạng thái `superseded`. Version đã xuất hiện trên lịch sử `main` không được kích hoạt lại bằng cách hạ rồi tăng version. Khi chạy lại một lần phát hành cũ, Deploy còn đối chiếu với manifest Portable đã ký trên production và giữ bản hiện hành nếu version đã được phát hành hoặc bị vượt qua.

## Khắc phục lỗi

| Hiện tượng | Kiểm tra và xử lý |
| --- | --- |
| Store job chờ runner | Xem **Settings → Actions → Runners**, bật máy MAMBO và dịch vụ runner, đối chiếu ba label. Trong lúc chờ, kiểm tra trạng thái Deploy ở lần chạy riêng. |
| Thư mục StoreUploader không truy cập được | Đăng nhập bằng tài khoản quản lý runner, xác nhận đúng ổ `C:` và quyền ghi vào `C:\Dat\StoreUploader`. Chạy **Test Store Runner** để kiểm tra kết nối rồi chạy lại job lỗi. |
| Artifact hết hạn hoặc thiếu | Chạy lại toàn bộ workflow MSIX của lần push gốc để tạo artifact mới. Job Store nhận ID từ chính lần build đó. |
| Sai SHA-256, identity, publisher hoặc version | Xem log bước xác minh và đối chiếu với `desktop/msix/AppxManifest.xml` và `desktop/release.json` tại commit trong run. Nếu metadata trong mã nguồn sai, sửa và dùng version cao hơn trên `main`. |
| Hồ sơ đã chuẩn bị bị lỗi hoặc xung đột | Kiểm tra `preparation.json`, checksum và trạng thái version trong Partner Center. Khôi phục thư mục từ bản sao đúng hoặc chuyển sang version mới. Giữ thư mục đã chuẩn bị làm mốc chống trùng. Thư mục tạm bắt đầu bằng `.staging-` có thể dọn sau khi job liên quan đã dừng. |
| Deploy lỗi khi khôi phục bản đang công bố | Kiểm tra đường dẫn manifest Windows, gói Linux và tệp checksum trên tên miền chính. Sửa nguồn phát hành hoặc kết nối rồi chạy lại workflow gốc. |
| Merge mà không có bản phát hành | Xem job **plan**. Đổi changelog, chạy thủ công Deploy hoặc commit có version cũ sẽ giữ gói đã phát hành. Nếu một lần phát hành thật lỗi giữa chừng, dùng **Re-run failed jobs** trên đúng lần push tăng version. |
