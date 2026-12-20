# Ảnh giới thiệu OnlyNho

Trang `/#/tools` và các liên kết cũ `/#/tools/whiteboard`, `/#/tools/graph`, `/#/tools/workspace` đều mở trang tải OnlyNho. Ảnh trong `web/src/onlynho/` được chụp từ OnlyNho 3.0.0 bằng Avalonia Headless và Skia ở 1440 × 900 px.

## Chụp lại khi cập nhật ứng dụng

Đặt mã nguồn [OnlyNho](https://github.com/mambooj367/OnlyNho) đúng phiên bản cần giới thiệu cạnh thư mục MamboOJ. Dùng .NET SDK 10 và chạy từ thư mục gốc MamboOJ.

```sh
dotnet run --project scripts/onlynho-preview -c Release -- web/src/onlynho
cp ../OnlyNho/native/OnlyNho/Assets/header.png web/src/onlynho/logo.png
```

Script dùng 165 nét trong `branding/preview/whiteboard.mambo-board` cùng dữ liệu ví dụ để chụp bảng Fibonacci, đồ thị có trọng số, chế độ chia đôi minh họa Dijkstra và bảng ký hiệu toán học. Kiểm tra ảnh rồi đưa các tệp PNG vào cùng bản cập nhật trang tải.

## Kiểm tra khi triển khai

Vite gắn mã băm vào tên ảnh khi build. Sau đó `scripts/capture-utilities-previews.mjs` kiểm tra các tham chiếu trong bản build, dùng Chromium giải mã riêng từng ảnh, đối chiếu bốn ảnh với bản gốc và sao chép chúng đến `dist/utilities-previews/` để duy trì các URL cũ. Bước này không cần mã nguồn OnlyNho hay .NET.
