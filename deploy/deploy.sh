#!/usr/bin/env bash
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/neraca}"
SERVICE_NAME="${SERVICE_NAME:-neraca}"
APP_USER="${APP_USER:-www-data}"
MIGRATE=0

for arg in "$@"; do
    case "$arg" in
        --migrate) MIGRATE=1 ;;
        *)
            echo "argumen tidak dikenal: $arg" >&2
            exit 1
            ;;
    esac
done

if [ "$(id -u)" -ne 0 ]; then
    echo "ERROR: jalankan sebagai root: sudo bash docs/deploy.sh" >&2
    exit 1
fi

cd "$APP_DIR"

if [ ! -f .env ]; then
    echo "ERROR: .env tidak ditemukan di $APP_DIR" >&2
    exit 1
fi

echo "==> git pull"
git pull --ff-only

echo "==> siapkan folder runtime"
mkdir -p logs
chown -R "$APP_USER":"$APP_USER" logs

echo "==> npm install"
npm ci

echo "==> build frontend"
npm run build

echo "==> postgres via docker"
docker compose up -d db

for i in $(seq 1 30); do
    if docker compose exec -T db pg_isready -U bunga -d bunga >/dev/null 2>&1; then
        break
    fi
    sleep 1
done

DB_PORT="$(docker compose port db 5432 | sed 's/.*://')"
echo "==> DB host port: ${DB_PORT}"
sed -i "s#\(postgres://[^@]*@[^:/]*:\)[0-9]\+\(/bunga\)#\1${DB_PORT}\2#" .env

if [ "$MIGRATE" -eq 1 ]; then
    echo "==> migrate"
    npm run migrate
else
    echo "==> migrate dilewati (pakai --migrate bila ada migrasi baru)"
fi

echo "==> permission akhir"
chown -R "$APP_USER":"$APP_USER" dist 2>/dev/null || true

if command -v pm2 >/dev/null 2>&1; then
    echo "==> restart pm2"
    pm2 restart "$SERVICE_NAME" || pm2 start "npx tsx server.ts" --name "$SERVICE_NAME" --cwd "$APP_DIR"
    pm2 save
elif systemctl list-unit-files | grep -q "^${SERVICE_NAME}.service"; then
    echo "==> restart systemd"
    systemctl restart "$SERVICE_NAME"
else
    echo "PERINGATAN: pm2/systemd tidak ditemukan."
    echo "Jalankan manual: cd $APP_DIR && NODE_ENV=production npx tsx server.ts"
fi

echo "Selesai. Cek log/nginx dan aplikasi."
