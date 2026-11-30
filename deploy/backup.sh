#!/usr/bin/env bash
# Резервна копія бази та завантажених файлів. Запуск: ./deploy/backup.sh
# Каталог копій задається змінною BACKUP_DIR, за замовчуванням ~/backups
set -euo pipefail

cd "$(dirname "$0")/.."

dir="${BACKUP_DIR:-$HOME/backups}"
stamp="$(date +%Y%m%d-%H%M%S)"

mkdir -p "$dir"

docker compose exec -T db pg_dump -U gamelib -d gamelib | gzip > "$dir/db-$stamp.sql.gz"

docker run --rm \
  -v gamelib_uploads:/data:ro \
  -v "$dir":/backup \
  alpine tar czf "/backup/uploads-$stamp.tar.gz" -C /data .

# Копії старші за 14 днів видаляються
find "$dir" -type f -mtime +14 -delete