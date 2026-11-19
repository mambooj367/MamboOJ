# MamboOJ

MamboOJ là online judge thử nghiệm dành cho một người dùng. Website React/Vite và database Supabase hoạt động độc lập với máy chấm. Laptop đã tắt vẫn có thể nhận bài vào hàng đợi khi Supabase đang hoạt động.

## Trạng thái bản Beta

- 24 bài từ MamboOJ được khôi phục, từ MBO001 đến MBO024. Bộ test ban đầu có 168 testcase thuộc 18 chủ đề.
- Có tìm kiếm theo tên hoặc mã bài, bộ lọc, hồ sơ, trình soạn mã, quản trị nội dung, lịch sử nộp bài và xếp hạng ICPC/IOI.
- PostgreSQL kiểm tra quyền sử dụng, giữ phiên bản test của mỗi bài nộp và cấp lease cho một worker tuần tự.
- Worker Linux dùng GCC, Python và IOI Isolate. Lệnh `doctor` phải chạy qua đủ AC, WA, TLE, MLE, RE, CE và OLE trước khi worker nhận bài.
- Bản phát hành này đã kiểm thử database bằng PostgreSQL trong bộ nhớ, build frontend và chạy giao diện với Supabase. Sandbox vẫn cần kiểm thử trên WSL2 của chủ dự án.

## Chạy frontend

Cần Node.js 22 LTS hoặc mới hơn.

```bash
npm ci
cp .env.example .env.local
npm run dev
```

Điền API URL và `sb_publishable_...` từ Supabase vào hai biến trong `.env.local`. Trên PowerShell, dùng `Copy-Item .env.example .env.local`. Chạy `npm run build` để tạo thư mục `dist/`.

## Thiết lập và kiểm thử

| Việc | Tài liệu |
|---|---|
| Supabase, tài khoản chủ, Cloudflare Pages, định dạng dữ liệu test và sao lưu | [docs/DEPLOY.md](docs/DEPLOY.md) |
| Windows 11 + WSL2, IOI Isolate, worker key và chuyển VPS | [docs/WORKER.md](docs/WORKER.md) |
| Kiểm thử database và chấm bài từ đầu đến cuối | [docs/TESTING.md](docs/TESTING.md) |

`db/` chứa SQL và test ẩn để quản trị và phục hồi. Chỉ phát hành thư mục `dist/` khi đưa frontend lên Cloudflare Pages. Gói mã nguồn chứa test ẩn dành cho người quản trị.
