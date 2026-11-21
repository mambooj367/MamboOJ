# Chạy Judge Worker trên Windows 11 và VPS

Worker chạy độc lập, kết nối HTTPS ra Supabase. Máy WSL không cần mở cổng đến Internet. Thiết lập này dành cho một Ubuntu 24.04 amd64 riêng dùng để chấm.

## 1. Cài Ubuntu trên WSL2

Mở PowerShell có quyền Admin. Nếu Ubuntu 24.04 chưa có, chạy:

```powershell
wsl --update
wsl --install -d Ubuntu-24.04
wsl --list --verbose
```

Kiểm tra cột VERSION là 2. Trong Ubuntu dành riêng cho judge, thêm các mục sau vào `/etc/wsl.conf`. Nếu đã có nội dung, hợp nhất các mục.

```ini
[boot]
systemd=true
[automount]
enabled=false
[interop]
enabled=false
appendWindowsPath=false
```

Từ PowerShell chạy `wsl --terminate Ubuntu-24.04`, sau đó mở lại Ubuntu. Giữ mã nguồn và thư mục tạm trên hệ thống tệp Linux của distro. Nếu cần chuyển ZIP từ Windows lần đầu, chép trước khi tắt automount hoặc qua đường dẫn `\\wsl.localhost\Ubuntu-24.04` khi distro đang mở. 

## 2. Cài toolchain và IOI Isolate

```bash
sudo apt update
sudo apt install g++ python3 curl ca-certificates
sudo install -d -m 0755 /etc/apt/keyrings
curl -fsS https://www.ucw.cz/isolate/debian/signing-key.asc | sudo tee /etc/apt/keyrings/isolate.asc >/dev/null
printf '%s\n' 'deb [arch=amd64 signed-by=/etc/apt/keyrings/isolate.asc] http://www.ucw.cz/isolate/debian/ noble-isolate main' | sudo tee /etc/apt/sources.list.d/mambo-isolate.list >/dev/null
sudo apt update
sudo apt install isolate
isolate --version
sudo systemctl start isolate.service
```

Dùng bản Isolate 2.6 trở lên có cgroup v2. Cập nhật các gói của distro judge định kỳ. Isolate chạy chương trình thí sinh với UID hạn chế, namespace mạng riêng và giới hạn bộ nhớ cgroup. Dịch vụ quản lý Isolate cần kernel Linux hỗ trợ đầy đủ các tính năng này.

Giải nén mã nguồn trong Ubuntu. Từ thư mục dự án:

```bash
sudo bash scripts/prepare-isolate.sh
sudo install -d -m 0755 /opt/mambo-oj/judge
sudo install -m 0644 judge/*.py judge/asktreelib.h judge/asktree_driver.cpp /opt/mambo-oj/judge/
sudo -u mambo-judge -H python3 /opt/mambo-oj/judge/main.py doctor
```

`prepare-isolate.sh` tạo tài khoản `mambo-judge`, thư mục thiết bị giới hạn và tmpfs cho sandbox. Script chỉ dành cho distro judge riêng và từ chối tiếp tục nếu tìm thấy Isolate mount ngoài các vị trí chuẩn. Chạy lại script sau khi distro/VM khởi động và trước khi worker chạy nếu chưa cấu hình mount cố định. Chỉ khởi động worker khi `doctor` hoàn tất đủ mã trạng thái. 

## 3. Đăng ký khóa và chạy

Lấy URL và publishable key trong project MamboOJ. Thay các giá trị mẫu sau.

```bash
sudo -u mambo-judge -H python3 /opt/mambo-oj/judge/provision_key.py \
  --url https://exybmhfdfgjasfxprxdw.supabase.co \
  --publishable-key sb_publishable_THAY_KEY \
  --out /var/lib/mambo-judge/worker.env
```

Công cụ ghi token thật vào file riêng chỉ tài khoản worker đọc. Chép **dòng SQL được in ra** vào SQL Editor của đúng project rồi chạy. Khóa lưu trong database là SHA-256 của token riêng. Nếu đã tạo file cùng tên, script dừng để tránh ghi đè.

```bash
sudo -u mambo-judge -H bash -c 'set -a; . /var/lib/mambo-judge/worker.env; set +a; exec python3 /opt/mambo-oj/judge/main.py run'
```

Giữ quá trình này chạy trong WSL. Khi worker gửi heartbeat, website chuyển sang **Judge Online**. Sau 90 giây không có heartbeat, giao diện ghi ngoại tuyến. Bài đang chấm có thể được cấp lại khi worker trở lại. Ba lần chấm lỗi hạ tầng kết thúc bằng JE để hàng đợi tiếp tục.

Tệp môi trường điều chỉnh `JUDGE_MAX_MEMORY_MB`, `JUDGE_BOX_ID` và `JUDGE_BUDGET_SECONDS`. GNU C++23 mặc định không bật. Chỉ đặt `JUDGE_CPP23_QUALIFIED=1` nếu đã xác nhận toolchain trên chính máy worker. GNU C++17 là lựa chọn mặc định của người nộp.

Các bài trong `TDDL26_Dong` có giới hạn bộ nhớ 500 MiB. Trên máy worker có đủ RAM, đặt `JUDGE_MAX_MEMORY_MB=512` trong tệp môi trường và khởi động lại dịch vụ. Cài lại các tệp worker ở bước 2 trước khi công bố `vlan` và `asktreez`.

Cài lại worker theo bước 2 và khởi động lại trước khi công bố `PILLAR`, `RELIEF` và `SCALE` trong `TDDL_Thuan`. Ba bài dùng bộ chấm điểm từng phần trong `judge/thuan.py`.

Cập nhật worker lên phiên bản có `judge/ndung.py` trước khi công bố các bài B, C, D, E và N trong `TDDL_NDung`. Bài K cần worker nhận được giới hạn bộ nhớ 512 MiB.

## 4. Chuyển sang VPS

Dùng VM Linux riêng có systemd/cgroup v2 hiện đại và tối thiểu khoảng 2 GiB RAM cho cấu hình mặc định. Thực hiện phần Linux ở trên và chạy `doctor` trước. Dừng worker WSL rồi đăng ký bộ key mới ở VPS, sau đó bật worker VPS. Giữ cùng project Supabase và frontend.

Có thể chạy bằng systemd với mẫu `judge/mambo-judge.service`. Đặt file biến môi trường ở `/etc/mambo-judge.env` với quyền `0600`, đặt mã ở `/opt/mambo-oj/judge` và cấu hình mount tmpfs cố định tại box root trên VPS trước khi bật service tự khởi động.

[Microsoft WSL config](https://learn.microsoft.com/en-us/windows/wsl/wsl-config) · [IOI Isolate](https://www.ucw.cz/isolate/isolate.1.html) · [Gói Isolate Ubuntu](https://cms.readthedocs.io/en/latest/Installation.html#ubuntu)
