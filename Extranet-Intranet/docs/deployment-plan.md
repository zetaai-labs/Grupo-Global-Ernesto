# Deployment plan (draft — pending client confirmation)

The client has not yet confirmed AWS or a self-managed VPS. This plan covers both.

## Common requirements

1. Set real `JWT_SECRET`, `DATABASE_URL` and `SEED_USER_PASSWORD` in the environment (never commit them).
2. Run `NODE_ENV=production` so CORS only accepts `FRONTEND_ORIGIN` (the localhost-port exemption is dev-only).
3. Terminate HTTPS at Nginx / ALB / CloudFront. Redirect HTTP → HTTPS.
4. Serve the built frontend (`npm run build`) as static assets behind the same domain or a verified CORS origin.
5. Run the backend behind a process manager (systemd / PM2 / ECS) on port 5000.
6. Schedule `npm run db:init` and `npm run db:seed` only during initial setup; never on every deploy.
7. Store uploads and backups on persistent volumes. Migrate to S3-compatible storage when approved.
8. Ship logs to a central location; never print secrets.

## Option A — AWS

- RDS PostgreSQL (private subnet), EC2/ECS for the API, S3 + CloudFront for the frontend.
- Secrets in SSM Parameter Store / Secrets Manager, injected at runtime.
-RDS automated backups plus the application's file backups copied to S3.

## Option B — client VPS

- Docker Compose with Postgres and the app, Nginx reverse proxy, Let's Encrypt certificates.
- Off-site copy of `storage/backups` (cron + rsync / object storage).

## Cutover checklist

- [ ] HTTPS enabled and HSTS set
- [ ] Production CORS origin configured
- [ ] Secrets rotated and stored outside the repo
- [ ] Database restore tested from a real backup
- [ ] MFA enabled for administrators
- [ ] Monitoring and error logging enabled
