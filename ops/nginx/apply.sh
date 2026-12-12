#!/bin/sh
# Run as root on the VPS with the candidate config as the first argument.
set -eu
candidate=${1:?Pass the candidate Nginx config path}
target=/etc/nginx/sites-available/media-craft-boost
active=/etc/nginx/sites-enabled/media-craft-boost
test "$(readlink -f "$active")" = "$target"
test -s "$candidate"
nginx -t
mkdir -p /var/backups/nginx
backup=$(mktemp /var/backups/nginx/media-craft-boost.XXXXXXXX.conf)
cp -p "$target" "$backup"
rollback() {
    cp -p "$backup" "$target"
    nginx -t && systemctl reload nginx
}
trap 'rollback' HUP INT TERM
if ! install -m 644 "$candidate" "$target"; then
    rollback
    exit 1
fi
if ! nginx -t || ! systemctl reload nginx; then
    rollback
    exit 1
fi
trap - HUP INT TERM
echo "Applied Nginx config; backup: $backup"
