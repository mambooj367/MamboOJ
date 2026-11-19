#!/usr/bin/env bash
set -euo pipefail
if [[ $EUID != 0 ]]; then
  echo 'Chạy qua sudo trên distro riêng cho Judge.' >&2
  exit 1
fi
if ! test -f /sys/fs/cgroup/cgroup.controllers; then
  echo 'Thiếu cgroup v2.' >&2
  exit 1
fi
if ! command -v isolate >/dev/null; then
  echo 'Cài IOI Isolate trước.' >&2
  exit 1
fi
if systemctl is-active --quiet mambo-judge.service; then
  echo 'Dừng mambo-judge.service trước khi cấu hình.' >&2
  exit 1
fi
systemctl start isolate.service
getent passwd mambo-judge >/dev/null || useradd --system --user-group --create-home --home-dir /var/lib/mambo-judge --shell /usr/sbin/nologin mambo-judge
if getent group isolate >/dev/null; then usermod -aG isolate mambo-judge; fi
install -d -m 0755 -o root -g root /var/lib/mambo-dev
for device in 'null 3' 'zero 5' 'random 8' 'urandom 9'; do
  read -r name minor <<< "$device"
  path=/var/lib/mambo-dev/$name
  if [[ ! -e $path ]]; then mknod -m 0666 "$path" c 1 "$minor"; fi
done
# Bootstrap checks the configured box root before the dedicated mount is made.
box="$(runuser -u mambo-judge -- isolate --cg --box-id=0 --init)"
runuser -u mambo-judge -- isolate --cg --box-id=0 --cleanup
root="$(dirname -- "$box")"
case "$root" in
  /var/lib/isolate|/var/local/lib/isolate) ;;
  *) printf 'Kiểm tra box root theo cấu hình Isolate: %s\n' "$root" >&2; exit 1 ;;
esac
if mountpoint -q "$root"; then
  if [[ $(findmnt -rn -o FSTYPE -M "$root") != tmpfs ]]; then
    echo 'Box root đang là mount khác; cần một tmpfs riêng.' >&2
    exit 1
  fi
else
  mount -t tmpfs -o size=192m,nr_inodes=12000,nosuid,nodev,mode=0755 tmpfs "$root"
fi
printf 'Đã chuẩn bị Isolate tại %s. Chạy doctor bằng tài khoản mambo-judge.\n' "$root"
