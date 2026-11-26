# Meet In The Middle

Thư mục nằm trong **Kho bài** sau khi đăng nhập. Từng bài có mục **Nguồn** dẫn đến đề gốc hoặc bài viết tham khảo. CSES1628 và CSES1642 dùng mã CSES hiện có để giữ lịch sử bài nộp và liên kết cũ.

## Đưa bộ đề vào Supabase

1. Cập nhật các tệp Python của Judge Worker và khởi động lại dịch vụ. CSES1642, Kattis Playlist và CF995E dùng checker chấp nhận nhiều đáp án hợp lệ. [Cài đặt Judge Worker](WORKER.md)
2. Tải `mambo-meet-in-the-middle.json.gz` từ nhánh `testsets/meet-in-the-middle` của kho riêng MamboOJ. Giữ gói test trong khu vực quản trị. [Tệp nhập](https://github.com/mambooj367/MamboOJ/blob/testsets/meet-in-the-middle/db/imports/mambo-meet-in-the-middle.json.gz)
3. Trong **Quản trị → Bài tập → Nhập bộ đề Meet In The Middle**, chọn gói và bấm **Nhập và cập nhật test**.

Lượt nhập tạo phiên bản test mới cho bài có sẵn và giữ trạng thái công bố. Bài Đếm bộ ba tăng cập nhật giới hạn và phần mô tả nhóm điểm trong đề tiếng Việt và tiếng Anh. Bài đã lưu trữ được bỏ qua. Bài nộp cũ giữ phiên bản dùng tại thời điểm nộp cho đến khi admin chấm lại.

Để chỉ cập nhật bài Đếm bộ ba tăng, dùng tệp dưới đây trong cùng mục nhập. Các nhóm có giới hạn lần lượt là 80, 500, 2.000 và 200.000 phần tử. [Bộ test Đếm bộ ba tăng](https://github.com/mambooj367/MamboOJ/blob/testsets/meet-in-the-middle/db/imports/MITM_INCTRIPLE-tests-v2.json.gz)

Điểm một nhóm được tính khi bài nộp vượt qua toàn bộ test trong nhóm. Tổng trọng số mỗi bài là 100. Nội dung đề được diễn giải cho MamboOJ. Các đề có ghi giới hạn bản luyện tập dùng đúng giới hạn hiển thị trên website.

| Bài | Số test | Điểm từng nhóm |
| --- | ---: | --- |
| CSES1628 · Meet in the Middle | 32 | 20 / 25 / 55 |
| DTTUI1 · Cái túi 1 | 29 | 20 / 25 / 55 |
| CSES1642 · Sum of Four Values | 33 | 20 / 25 / 55 |
| Kattis · Playlist | 32 | 20 / 30 / 50 |
| DGOLD · Chia vàng | 32 | 20 / 25 / 55 |
| LQDDIV · Phân tập | 32 | 20 / 25 / 55 |
| MBIPALIN · Bipalindrome | 32 | 20 / 25 / 55 |
| CF888E · Maximum Subsequence | 44 | 20 / 25 / 55 |
| CF1006F · Xor-Paths | 46 | 20 / 20 / 20 / 40 |
| CF995E · Number Clicker | 42 | 20 / 25 / 55 |
| ARC135F · Delete 1, 4, 7, ... | 58 | 15 / 20 / 25 / 40 |
| VNOI Wiki · Đếm bộ ba tăng | 41 | 20 / 30 / 20 / 30 |

DGOLD, LQDDIV, MBIPALIN và ARC135F ghi rõ giới hạn của bản luyện tập vì các trang đề gốc không truy cập được từ workspace. Playlist dùng giới hạn 8 giây trên MamboOJ. Bài đếm bộ ba tăng lấy ý tưởng từ bài viết Meet in the Middle của Lê Minh Hoàng. [VNOI Wiki](https://wiki.vnoi.info/algo/basic/meet-in-the-middle)
