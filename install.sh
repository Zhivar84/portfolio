#!/usr/bin/env bash
set -euo pipefail
umask 077

horizon= accent= title= muted= good= bad= reset=
if [[ -t 1 && ${TERM:-dumb} != dumb && -z ${NO_COLOR:-} ]]; then
  horizon=$'\e[38;5;204m' accent=$'\e[38;5;215m' title=$'\e[1m' muted=$'\e[90m'
  good=$'\e[92m' bad=$'\e[91m' reset=$'\e[0m'
fi
columns=$(tput cols 2>/dev/null || echo 0)
step() { printf '\n  %s%02d / 06%s   %s%s%s\n' "$accent" "$1" "$reset" "$title" "$2" "$reset"; }
ok() { printf '     %s✓%s  %s\n' "$good" "$reset" "$1"; }
fail() { printf '     %s✗%s  %s\n' "$bad" "$reset" "$1" >&2; exit 1; }

# Keep package and system logs out of the prompts. No interactive command runs here.
task() {
  local label=$1 start=$SECONDS
  shift
  if [[ ! -t 1 || ${ZHIVAR_VERBOSE:-0} == 1 ]]; then
    "$@"
  else
    printf '     %s›%s  %s …\n' "$accent" "$reset" "$label"
    if ! "$@" >"$work/output" 2>&1; then
      tail -n 16 "$work/output" >&2
      fail "$label failed. Check the output above and retry."
    fi
    if [[ -n $accent ]] && (( columns > ${#label} + 12 )); then
      printf '\e[A\r\e[K'
    fi
  fi
  ok "$label  ${muted}$((SECONDS-start))s$reset"
}

if (( columns >= 46 )); then
  printf '\n  %s        ╲  │  ╱%s\n' "$accent" "$reset"
  printf '  %s          ▄▄▄          %s%sZ H I V A R%s\n' "$accent" "$reset" "$title" "$reset"
  printf '  %s      ─  █████  ─      %sServer setup%s\n' "$accent" "$reset" "$reset"
  printf '  %s    ▄█▄ ▀▀▀▀▀▀▀ ▄█▄    %sUbuntu 26.04%s\n' "$horizon" "$muted" "$reset"
  printf '  %s ▄▄█████▄▄ ▄▄▄██████▄%s\n' "$horizon" "$reset"
else
  printf '\n  %sZ H I V A R%s   Server setup\n' "$accent" "$reset"
fi
if [[ $EUID != 0 ]]; then fail "Run with sudo bash install-zhivar.sh"; fi
. /etc/os-release
if [[ "$ID" != ubuntu ]]; then fail 'Ubuntu 26.04 is the supported target.'; fi
if ! ( : </dev/tty ) 2>/dev/null; then fail 'Open an interactive terminal to run setup.'; fi
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
export DEBIAN_FRONTEND=noninteractive
step 1 "System packages"
task "Package index" apt-get update
task "Git, certificates and Python" apt-get install -y --no-install-recommends git ca-certificates python3
if ! command -v docker >/dev/null; then task "Docker engine" apt-get install -y docker.io; fi
if ! docker buildx version >/dev/null 2>&1; then task "Buildx" apt-get install -y docker-buildx; fi
if ! docker compose version >/dev/null 2>&1; then task "Compose" apt-get install -y docker-compose-v2; fi
task "Docker service" systemctl enable --now docker
docker compose version >/dev/null
docker buildx version >/dev/null
ok "Compose and Buildx available"

step 2 "Management tools"
task "Download from GitHub" git clone -q --depth=1 --branch main https://github.com/Zhivar84/portfolio.git "$work/portfolio"
home=/opt/zhivar
install -d -m 700 "$home"
for file in manage.py proxy.py ports.py compose.yml Caddyfile Portfolio.Dockerfile Python.Dockerfile; do
  install -m 600 "$work/portfolio/deploy/$file" "$home/$file"
done
printf '%s\n' '#!/bin/sh' 'exec /usr/bin/python3 /opt/zhivar/manage.py "$@"' > /usr/local/bin/zhivar
chmod 700 /usr/local/bin/zhivar
ok "Management command ready"
/usr/local/bin/zhivar install </dev/tty

step 6 "Daily maintenance"
for service in update backup; do
  printf '[Unit]\nDescription=Zhivar %s\nAfter=docker.service network-online.target\n[Service]\nType=oneshot\nTimeoutStartSec=45min\nExecStart=/usr/local/bin/zhivar %s\n' "$service" "$service" > "/etc/systemd/system/zhivar-$service.service"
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
task "Backup at 03:15 local time" systemctl enable --now zhivar-backup.timer
while true; do
  printf '     %s›%s  Check for updates daily at 00:45 UTC? [Y/n] ' "$accent" "$reset"
  read -r answer </dev/tty || fail 'No answer received.'
  case "${answer,,}" in
    n|no) task "Automatic updates paused" systemctl disable --now zhivar-update.timer; break ;;
    ''|y|yes)
      systemctl enable zhivar-update.timer --quiet
      task "Automatic updates enabled" systemctl restart zhivar-update.timer
      break ;;
    *) printf '        Enter y or n.\n' ;;
  esac
done
printf '\n  %s✓%s  %sSetup complete%s\n' "$good" "$reset" "$title" "$reset"
if [[ -f "$home/upstream.txt" ]]; then
  printf '     Route your HTTPS proxy to %s\n' "$(cat "$home/upstream.txt")"
  printf '     See %s/existing-proxy.nginx or %s/existing-proxy.caddy\n' "$home" "$home"
fi
printf '     %sSign in%s   https://%s/login\n' "$muted" "$reset" "$(sed -n 's/^DOMAIN=//p' "$home/.env")"
printf '     %sManage%s    %ssudo zhivar%s\n\n' "$muted" "$reset" "$accent" "$reset"
