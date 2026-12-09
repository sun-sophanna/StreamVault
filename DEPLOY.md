# StreamVault deployment

This deployment uses Docker Compose on a Linux host. Nginx is the only public service; PostgreSQL, Redis, and the API stay on the Compose network. The API runs migrations as a separate one-off command before it starts. HLS segments share a named volume with Nginx and are served only after the API validates a signed URL.

## Prerequisites

- Docker Engine and Compose plugin; ports 80 and 443 available.
- A domain pointed at the host and a Let's Encrypt certificate for that domain.
- A Telegram bot with admin rights in the storage channel. MTProto credentials are also needed for source-channel scanning and passive listening. The Telegram account must remain a member of referenced source channels.
- Enough disk for PostgreSQL, Redis persistence, upload temp files, stream cache, and HLS renditions. HLS output is not included in database backups.

## Configure

1. Copy `deploy/.env.example` to `deploy/.env`. Keep it readable only by the deploy user (`chmod 600 deploy/.env`). Fill every secret with a unique random value. The password in `DATABASE_URL` must match `POSTGRES_PASSWORD`; URL-encode special characters.
2. Set `SERVER_NAME` and `CORS_ORIGIN` to the public domain. `CORS_ORIGIN` must be the full HTTPS origin with no trailing slash. Set Telegram credentials and the storage chat ID. The web bot username is embedded at build time, so rebuild Nginx after changing it.
3. Obtain a certificate on the host before starting Nginx. For an initial certificate, with port 80 free, run `sudo certbot certonly --standalone -d your.domain.example`. The Compose file mounts `/etc/letsencrypt` read-only. Set `SERVER_NAME` to the certificate's exact domain.
4. Build and start dependencies, then run migrations and start the application:

```sh
docker compose --env-file deploy/.env -f docker-compose.prod.yml build
docker compose --env-file deploy/.env -f docker-compose.prod.yml up -d postgres redis
docker compose --env-file deploy/.env -f docker-compose.prod.yml run --rm api node dist/database/migrate.js
docker compose --env-file deploy/.env -f docker-compose.prod.yml up -d api nginx
curl -fsS https://your.domain.example/api/health
```

`/api/health/live` is a lightweight process check. `/api/health` checks PostgreSQL, Redis, and Telegram and returns 503 if any dependency is unavailable or Telegram is not configured. The API container needs outbound access to Telegram.

## Operations

Before each upgrade, take a database backup. Rebuild images, run migrations, then recreate the services. The API uses `synchronize: false` and never changes the schema on startup.

```sh
./scripts/backup-db.sh ./backups
docker compose --env-file deploy/.env -f docker-compose.prod.yml build
docker compose --env-file deploy/.env -f docker-compose.prod.yml run --rm api node dist/database/migrate.js
docker compose --env-file deploy/.env -f docker-compose.prod.yml up -d api nginx
```

The backup script writes a timestamped PostgreSQL custom-format archive with mode 600. Store an encrypted copy off-host and regularly test restore. Export the file inventory, including Telegram message references, with:

```sh
docker compose --env-file deploy/.env -f docker-compose.prod.yml exec -T api node dist/operations/export-files.js > files.csv
```

To restore, **stop the API and Nginx first** so no new writes occur. Restore the database from a tested backup, then run any newer migrations and restart. The `--clean` option replaces existing objects in the target database:

```sh
docker compose --env-file deploy/.env -f docker-compose.prod.yml stop api nginx
docker compose --env-file deploy/.env -f docker-compose.prod.yml exec -T postgres sh -c 'exec pg_restore --clean --if-exists --no-owner --no-acl -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < backups/streamvault-YYYYMMDDTHHMMSSZ.dump
docker compose --env-file deploy/.env -f docker-compose.prod.yml run --rm api node dist/database/migrate.js
docker compose --env-file deploy/.env -f docker-compose.prod.yml up -d api nginx
```

Database restore does not restore Telegram messages or HLS segments. Preserve Telegram channels and their bot permissions; HLS can be regenerated. PostgreSQL, Redis, upload, cache, and HLS volumes persist across container recreation. Back up the HLS volume separately if regeneration time matters.

Renew Let's Encrypt certificates with host Certbot. After renewal, reload Nginx with `docker compose --env-file deploy/.env -f docker-compose.prod.yml exec nginx nginx -s reload`. Schedule both commands with the host's timer or cron.

## Environment variables

`deploy/.env.example` lists production values. Required API settings: `DATABASE_URL`, `REDIS_URL`, `CORS_ORIGIN`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `JWT_ACCESS_TTL`, `JWT_REFRESH_TTL`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_STORAGE_CHAT_ID`, `TELEGRAM_WEBHOOK_URL`, and `TELEGRAM_WEBHOOK_SECRET`. The public webhook URL must include `/api/telegram/webhook`. Compose also needs `SERVER_NAME` and `POSTGRES_PASSWORD`. Set `TELEGRAM_API_ID`, `TELEGRAM_API_HASH`, and `TELEGRAM_SESSION` for MTProto features. The Compose file sets `TRUST_PROXY`, `HLS_STORAGE_PATH`, `HLS_USE_X_ACCEL`, `UPLOAD_TMP_DIR`, and `STREAM_CACHE_DIR` for its topology. Review `STREAM_CACHE_GB` and `TRANSCODE_CONCURRENCY` against available disk and CPU.

## Security checklist

- Generate distinct long JWT secrets and a strong database password. Keep `.env` out of Git, logs, and shared backups. Rotate Telegram bot token and session if exposed.
- Allow inbound 80 and 443 only; restrict SSH. Do not publish PostgreSQL, Redis, or API ports. Keep Docker and base images patched.
- Serve HTTPS with a valid Let's Encrypt certificate and automatic renewal. Keep HTTP redirected to HTTPS. Verify `CORS_ORIGIN` and the proxy trust setting for the deployed topology.
- Keep the bot admin in the storage channel, limit linked users, and review `/api/admin/audit` after administrative changes.
- Back up and test restore of PostgreSQL; retain access to Telegram storage and referenced source channels. Monitor disk, worker failures, and `/api/health`.
- Use an external secret store or restricted env file in production. Keep Nginx access logging disabled for API paths that may contain signed tokens.

## Remaining deployment constraints

The on-disk stream cache and HLS volume are local to one host. Multiple API replicas need shared HLS storage, queue coordination, and a shared rate-limit store. The default `@nestjs/throttler` store is per process. This Compose file is intended for one API instance.
