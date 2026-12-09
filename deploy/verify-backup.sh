#!/usr/bin/env bash
# Перевірка відновлення з резервної копії. Останній файл db-*.sql.gz відновлюється
# у тимчасову базу, після чого кількість рядків у кожній таблиці порівнюється
# з робочою базою. Робоча база не змінюється, тимчасова видаляється наприкінці.
# Запускати одразу після ./deploy/backup.sh, коли ніхто не користується застосунком.
# Запуск: ./deploy/verify-backup.sh [файл копії]
# Каталог копій задається змінною BACKUP_DIR, за замовчуванням ~/backups
set -euo pipefail

cd "$(dirname "$0")/.."

dir="${BACKUP_DIR:-$HOME/backups}"
file="${1:-}"

if [[ -z "$file" ]]; then
  file="$(ls -1t "$dir"/db-*.sql.gz 2>/dev/null | head -n 1 || true)"
fi

if [[ -z "$file" || ! -f "$file" ]]; then
  echo "Backup file not found in $dir" >&2
  exit 2
fi

check_db="gamelib_restore_check"

psql_run() {
  docker compose exec -T db psql -U gamelib -X -q -v ON_ERROR_STOP=1 "$@"
}

cleanup() {
  psql_run -d postgres -c "DROP DATABASE IF EXISTS $check_db" >/dev/null 2>&1 || true
}
trap cleanup EXIT

cleanup
psql_run -d postgres -c "CREATE DATABASE $check_db" >/dev/null

echo "Restoring $file"
start="$(date +%s)"
gunzip -c "$file" | psql_run -d "$check_db" >/dev/null
elapsed="$(( $(date +%s) - start ))"

tables="$(psql_run -d gamelib -At -c "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename" | tr -d '\r')"

if [[ -z "$tables" ]]; then
  echo "No tables found in the working database" >&2
  exit 2
fi

printf '%-28s %10s %10s\n' "Table" "Source" "Restored"

total=0
mismatches=0
for table in $tables; do
  source_count="$(psql_run -d gamelib -At -c "SELECT count(*) FROM \"$table\"" | tr -d '\r')"
  restored_count="$(psql_run -d "$check_db" -At -c "SELECT count(*) FROM \"$table\"" | tr -d '\r')"

  mark=""
  if [[ "$source_count" != "$restored_count" ]]; then
    mark="  MISMATCH"
    mismatches=$((mismatches + 1))
  fi

  printf '%-28s %10s %10s%s\n' "$table" "$source_count" "$restored_count" "$mark"
  total=$((total + 1))
done

echo "Restored in ${elapsed} s, tables: ${total}, mismatches: ${mismatches}"

if [[ "$mismatches" -ne 0 ]]; then
  exit 1
fi