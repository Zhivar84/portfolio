#!/usr/bin/env bash
set -euo pipefail
umask 077
if [[ $EUID != 0 ]]; then echo "Run with sudo"; exit 1; fi
. /etc/os-release
if [[ "$ID" != ubuntu ]]; then echo 'Ubuntu 26.04 is the supported target.'; exit 1; fi
export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get install -y --no-install-recommends git ca-certificates python3
if ! command -v docker >/dev/null; then apt-get install -y docker.io; fi
if ! docker buildx version >/dev/null 2>&1; then apt-get install -y docker-buildx; fi
if ! docker compose version >/dev/null 2>&1; then apt-get install -y docker-compose-v2; fi
systemctl enable --now docker
docker compose version
docker buildx version
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
git clone -q --depth=1 --branch main https://github.com/Zhivar84/portfolio.git "$work/portfolio"
home=/opt/zhivar
install -d -m 700 "$home"
for file in manage.py proxy.py ports.py compose.yml Caddyfile Portfolio.Dockerfile Python.Dockerfile; do
  install -m 600 "$work/portfolio/deploy/$file" "$home/$file"
done
printf '%s\n' '#!/bin/sh' 'exec /usr/bin/python3 /opt/zhivar/manage.py "$@"' > /usr/local/bin/zhivar
chmod 700 /usr/local/bin/zhivar
/usr/local/bin/zhivar install </dev/tty
for task in update backup; do
  printf '[Unit]\nDescription=Zhivar %s\nAfter=docker.service network-online.target\n[Service]\nType=oneshot\nTimeoutStartSec=45min\nExecStart=/usr/local/bin/zhivar %s\n' "$task" "$task" > "/etc/systemd/system/zhivar-$task.service"
done
cat >/etc/systemd/system/zhivar-update.timer <<'UNIT'
[Unit]
Description=Check the four main branches
[Timer]
OnCalendar=*-*-* 00:45:00 UTC
Persistent=true
AccuracySec=1min
[Install]
WantedBy=timers.target
UNIT
cat >/etc/systemd/system/zhivar-backup.timer <<'UNIT'
[Unit]
Description=Daily Zhivar snapshot
[Timer]
OnCalendar=*-*-* 03:15:00
Persistent=true
[Install]
WantedBy=timers.target
UNIT
chmod 644 /etc/systemd/system/zhivar-{backup,update}.{timer,service}
systemctl daemon-reload
systemctl enable --now zhivar-backup.timer
if read -r -p 'Automatic updates once every 24 hours? [Y/n] ' answer </dev/tty && [[ "$answer" == [nN]* ]]; then
  systemctl disable --now zhivar-update.timer
else
  systemctl enable zhivar-update.timer
  systemctl restart zhivar-update.timer
fi
if [[ -f "$home/upstream.txt" ]]; then
  echo "Local service ready. Route your existing HTTPS proxy to $(cat "$home/upstream.txt")."
  echo "See $home/existing-proxy.nginx or $home/existing-proxy.caddy"
else
  echo 'Installed. Sign in at /login. Run sudo zhivar status to check services.'
fi
