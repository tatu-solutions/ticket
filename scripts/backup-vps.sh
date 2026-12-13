#!/bin/bash
# ==============================================================================
# Script de Backup Automático VPS — T-Desk (PostgreSQL + MongoDB + Uploads)
# Uso recomendado via cron diário às 03:00:
#   0 3 * * * /var/www/tdesk/scripts/backup-vps.sh >> /var/log/tdesk-backup.log 2>&1
# ==============================================================================

set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/tdesk}"
BACKUP_ROOT="${BACKUP_ROOT:-/var/backups/tdesk}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
TIMESTAMP="$(date '+%Y%m%d-%H%M%S')"
DEST_DIR="$BACKUP_ROOT/$TIMESTAMP"

mkdir -p "$DEST_DIR"

# Carregar variáveis do .env do backend (se existir)
if [ -f "$APP_DIR/backend/.env" ]; then
  set -a
  # shellcheck disable=SC1091
  . "$APP_DIR/backend/.env"
  set +a
fi

echo "📦 [$(date '+%Y-%m-%d %H:%M:%S')] Iniciando backup T-Desk em $DEST_DIR"

# 1. PostgreSQL
if command -v pg_dump >/dev/null 2>&1 && [ -n "${POSTGRES_DB:-}" ]; then
  echo "🗄️  Fazendo dump PostgreSQL ($POSTGRES_DB)..."
  PGPASSWORD="${POSTGRES_PASSWORD:-}" pg_dump \
    -h "${POSTGRES_HOST:-127.0.0.1}" \
    -p "${POSTGRES_PORT:-5432}" \
    -U "${POSTGRES_USER:-postgres}" \
    -d "$POSTGRES_DB" \
    --no-owner --no-acl | gzip > "$DEST_DIR/postgres-${POSTGRES_DB}.sql.gz"
  echo "✅ Dump PostgreSQL concluído."
else
  echo "⚠️  pg_dump não disponível ou POSTGRES_DB não definido — ignorado."
fi

# 2. MongoDB (Audit Logs)
if command -v mongodump >/dev/null 2>&1 && [ -n "${MONGODB_URI:-}" ]; then
  echo "🍃 Fazendo dump MongoDB..."
  mongodump --uri="$MONGODB_URI" --archive="$DEST_DIR/mongodb.archive.gz" --gzip >/dev/null 2>&1 || \
    echo "⚠️  MongoDB indisponível — dump ignorado."
fi

# 3. Uploads (anexos e logos)
if [ -d "$APP_DIR/backend/uploads" ]; then
  echo "📎 Compactando uploads..."
  tar -czf "$DEST_DIR/uploads.tar.gz" -C "$APP_DIR/backend" uploads
  echo "✅ Uploads compactados."
fi

# 4. Limpeza de backups antigos (retenção configurável)
echo "🧹 Removendo backups com mais de $RETENTION_DAYS dias..."
find "$BACKUP_ROOT" -mindepth 1 -maxdepth 1 -type d -mtime +"$RETENTION_DAYS" -exec rm -rf {} +

echo "🎉 Backup concluído com sucesso: $DEST_DIR"
