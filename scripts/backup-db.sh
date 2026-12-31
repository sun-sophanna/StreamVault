#!/usr/bin/env bash
set -euo pipefail

backup_dir="${1:-./backups}"
mkdir -p "$backup_dir"
backup_file="$backup_dir/streamvault-$(date -u +%Y%m%dT%H%M%SZ).dump"
temporary_file="$backup_file.partial"
trap 'rm -f "$temporary_file"' EXIT
docker compose --env-file deploy/.env -f docker-compose.prod.yml exec -T postgres sh -c 'exec pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "$temporary_file"
mv "$temporary_file" "$backup_file"
chmod 600 "$backup_file"
printf '%s\n' "$backup_file"
