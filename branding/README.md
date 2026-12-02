# Bộ nhận diện MamboOJ

Hai PNG do chủ dự án tự thiết kế, nhận từ `IMG.rar` ngày 02/12/2026.
Không vẽ lại, đổi màu, thay đường nét, thêm chữ hoặc trang trí.

| Master giữ nguyên byte | Tên trong gói đính kèm | SHA-256 |
| --- | --- | --- |
| `masters/header.png` (800 × 600) | `IMG/logo.png` | `2ebd2855872f9818e7500ac60e76f88aef623c438bf40975732024c6e072e4af` |
| `masters/icon.png` (512 × 512) | `IMG/icon.png` | `4b3bb90c339fc167bd3e76ec1c8748098ba1eb97209712bbd4990f1eabf65e7c` |

## Tạo lại tài nguyên

```sh
python -m pip install -r branding/requirements.txt
npm run generate:branding
node --test tests/branding.test.mjs
```

Script cần Python 3 và Pillow, chỉ dùng lúc tạo tài nguyên. App và website
không cần Python. PNG gốc không bị ghi lại hoặc sửa đổi. Bản header công khai
giữ nguyên byte master; React/Vite cũng nhập trực tiếp master để có URL theo hash.

Icon được bỏ phần lề hoàn toàn trong suốt khi tính khung hình, giữ toàn bộ
nội dung có alpha, thu phóng đồng dạng bằng LANCZOS và đặt giữa canvas RGBA.
Mỗi cạnh có lề tối thiểu khoảng 6,25%. Không thêm nền đặc hoặc chỉnh màu.
Các frame ICO được tạo độc lập từ master, không thu nhỏ nối tiếp qua nhiều cỡ.
Vì biểu tượng gốc có bố cục ngang, chi tiết chùm nho sẽ nhỏ ở 16 px;
script giữ đầy đủ thiết kế, không tự cắt riêng chùm nho để làm một icon khác.

Đầu ra:

- Website: `web/public/favicon.ico` (16/32/48), PNG 16/32/180/192/512,
  `site.webmanifest`, `assets/mambooj-header.png`.
- Windows: `desktop/resources/app.ico` (16/24/32/48/64/128/256).
- MSIX: `desktop/msix/Assets/*.png`, gồm logo nền trong suốt, scale
  100/125/150/200/400 và targetsize/unplated cho icon ứng dụng.
- Store listing: `store-listing/*.png` như bảng bên dưới.

HTML/manifest dùng `?v=<hash nội dung master>` cho favicon; HTTP headers yêu
cầu kiểm tra lại các icon có đường dẫn cố định. Đổi master rồi chạy script
sẽ đổi token. Khi thay master có chủ đích, cập nhật hash kiểm tra trong
`tests/branding.test.mjs` và bảng nguồn ở trên.

## Build và kiểm tra Windows

```sh
npm run build
npm run package:windows
node scripts/verify-windows-icon.mjs dist/downloads/MamboOJ-Utilities-win-x64.exe
npm run package:msix
```

Build Portable/Store tự dùng `github.com/akavel/rsrc` v0.10.2 được khóa trong
`desktop/tools/rsrc/go.mod` và `go.sum`, sinh `rsrc_windows_amd64.syso` từ ICO
trước khi Go build. Tệp `.syso` là đầu ra tạm được gitignore. Không có DLL hay
dependency runtime mới. Cửa sổ WebView2 dùng icon resource group ID **1**, nạp
riêng frame lớn/nhỏ theo DPI. Test Windows tạo cửa sổ Win32 ẩn và đọc lại
`WM_GETICON` để xác nhận cả hai icon đã được gắn vào cửa sổ thật.

Sau mỗi build, script đọc cây tài nguyên PE trong EXE thật, đối chiếu cả 7
frame với `app.ico`. Workflow Windows còn gọi `ExtractIconEx` của Shell để
kiểm tra icon lớn/nhỏ và lưu ảnh PNG kết quả. MSIX dùng MakePri để lập chỉ mục
scale/targetsize, rồi MakeAppx để kiểm tra/đóng gói và giải nén lại. Tất cả tệp
giải nén được so SHA-256 với layout, bao gồm EXE, PNG và `resources.pri`;
icon PE được kiểm tra lại trong EXE lấy ra từ gói.

Workflow **Build MamboOJ Utilities MSIX** xuất artifact gồm gói MSIX,
SHA256SUMS, manifest, resources.pri, EXE Portable kiểm thử, thư mục
`store-listing` và ảnh icon thực tế do Windows Shell trích xuất.
Artifact kiểm thử không phải bản Portable production đã ký. Không chạy
quy trình phát hành, không đổi khóa Ed25519, SHA-256, UID hoặc dữ liệu.

Icon cửa sổ/taskbar/shortcut Portable lấy từ EXE. Với shortcut tự tạo trên
Desktop, chọn EXE hiện tại trong **Properties → Change Icon** (index 0).
Không tự tạo shortcut hoặc sửa cài đặt Windows của người dùng. Nếu Windows
còn cache icon cũ, đóng app rồi bỏ ghim/ghim lại shortcut sau khi đã dùng EXE
mới. Start Menu của bản Store dùng tài nguyên logo trong MSIX. Việc giữ
Product Identity/Publisher/Store ID và đường dẫn hồ sơ đảm bảo không đổi
Package Family Name hay vị trí dữ liệu người dùng.

## Upload logo trên Microsoft Partner Center

1. Tải artifact của PR từ **Actions → Build MamboOJ Utilities MSIX** và giải nén.
2. Mở Partner Center, chọn đúng **MamboOJ Utilities**, Store ID
   **9P2G1TVC1ZPX**, rồi mở/tạo submission cần chỉnh sửa.
3. Vào **Store listings**, mở từng ngôn ngữ (Việt/Anh), tới phần ảnh/logo.
   Upload ảnh tương ứng trong `store-listing` nếu trường đó được hiển thị.

| Tệp | Canvas | Trường tương ứng |
| --- | --- | --- |
| `app-tile.png` | 300 × 300 | App tile icon (1:1) |
| `medium-logo.png` | 150 × 150 | Medium logo |
| `small-logo.png` | 71 × 71 | Small logo |
| `box-art.png` | 1080 × 1080 | 1:1 Box art |
| `poster-art.png` | 720 × 1080 | 2:3 Poster art |

Box/poster giữ nguyên icon, căn giữa trên canvas trong suốt, không có trang trí.
Partner Center có thể chỉ hiện một số trường theo loại sản phẩm/listing.
Chọn tùy chọn chỉ dùng ảnh listing đã upload nếu muốn Store ưu tiên các ảnh
này thay cho ảnh lấy từ package. Lưu từng ngôn ngữ và kiểm tra preview.

4. Phần **Packages** dùng MSIX tương ứng khi bạn cho phép phát hành một phiên
   bản mới. PR này giữ phiên bản **1.1.12 / 1.1.12.0**; không tự tăng để thay
   thế một package cùng phiên bản đã được Store nhận trước đó. Nếu Store
   yêu cầu số phiên bản cao hơn, chỉ tăng khi bạn phê duyệt việc phát hành.
5. Tự kiểm tra submission rồi gửi chứng nhận khi sẵn sàng. Workflow không
   upload hoặc publish lên Partner Center. Không cần mua chứng chỉ thương mại
   để Microsoft ký gói sau khi nhận qua Store.

Tham khảo chính thức:
[Store listing](https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msix/add-and-edit-store-listing-info),
[hình ảnh và logo MSIX](https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/screenshots-and-images).
