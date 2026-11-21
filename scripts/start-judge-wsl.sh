#!/bin/bash
set -euo pipefail
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

if ! /usr/bin/systemctl is-active --quiet mambo-judge.service; then
  /usr/local/lib/mambo-oj/prepare-isolate
  /usr/bin/systemctl start mambo-judge.service
fi

printf '\nMAMBO_JUDGE_STARTED\n'
# Keep the WSL session alive while systemd is running the judge.
while /usr/bin/systemctl is-active --quiet mambo-judge.service; do
  /usr/bin/sleep 15
done
