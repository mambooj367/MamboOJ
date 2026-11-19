# Kiểm thử MamboOJ

## Kiểm thử có thể chạy bên ngoài máy judge

```bash
npm ci
npm run test:db
npm run build
python3 -m compileall -q judge
```

Suite database tạo PostgreSQL cục bộ với schema và quyền của MamboOJ. Suite kiểm tra RLS, nội dung seed, nộp offline, yêu cầu gửi lại, giới hạn nộp, hết lease, chấm lại và xếp hạng. Kiểm tra này không dùng tài khoản thật hoặc worker token thật.

## Kiểm thử máy chấm WSL2

1. Chạy `doctor` theo [WORKER.md](WORKER.md). Kiểm tra đầu ra cho cả AC, WA, TLE, MLE, RE, CE và OLE. Doctor biên dịch và chạy các chương trình kiểm thử trong sandbox thật.
2. Chưa khởi động worker, đăng nhập bằng tài khoản Beta đã duyệt, nộp lời giải MBO001 sau đây. Kiểm tra **Pending** và tải lại trang để kiểm tra bài vẫn tồn tại.
3. Khởi động worker. Kiểm tra bài đi qua **Running** và **AC**. Bài ngắn có thể hoàn tất trước lượt tải trang tiếp theo. Ở chi tiết phải có version thật của g++, thời gian, bộ nhớ và điểm 100.
4. Nộp chương trình chỉ in `0` để kiểm tra WA. Dùng mục chấm lại trong Admin. Kiểm tra tập đề và hồ sơ cập nhật đúng.

```cpp
#include <iostream>
int main() {
    long long a, b;
    std::cin >> a >> b;
    std::cout << a + b << '\n';
}
```

Nếu `doctor` dừng, lưu thông báo lỗi và kiểm tra lần lượt version Isolate, cgroup v2, dịch vụ `isolate.service` và mục setup tmpfs. Nếu doctor đạt nhưng bài vẫn Pending, kiểm tra worker đăng ký đúng project và thông báo khởi động. Nếu có lỗi kết nối, kiểm tra trạng thái Supabase trước.
