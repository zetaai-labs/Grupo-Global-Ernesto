# Requirements Matrix — Global Group Platform

Status legend: ✅ implemented · 🟡 partial · ⬜ planned

## Core access & security

| Requirement | Status | Notes |
|---|---|---|
| Individual user login (email/password) | ✅ | JWT, bcrypt hashes, PostgreSQL users |
| Role-based access control | ✅ | admin / employee / partner plus expanded role set |
| Regional delegation access (EU / India / Global) | ✅ | region in token, SQL-scoped queries |
| MFA (TOTP) | ✅ | setup, enable/disable, verify on login |
| Password reset flow | ✅ | token request + confirm |
| Suspended user blocked immediately | ✅ | active status reloaded from DB on every request |
| Login rate limiting | ✅ | configurable attempts per 15 minutes per IP |
| Audit trail | ✅ | integrity-checked, exportable, admin-only |
| Folder/file permissions (view/edit/share) | ✅ | `folder_permissions` table + middleware |
| Secret management | ✅ | server refuses to start without JWT_SECRET / DATABASE_URL |
| OIDC single sign-on | ✅ | provider account binding, MFA cannot be skipped |
| WebAuthn / passkeys | ✅ | `webauthn.controller.js` |
| Sign-in link handed over by an administrator | ✅ | `POST /api/users/:id/setup-link`; works without SMTP |
| Register with Google / Microsoft | ✅ | OIDC `purpose=register` fills the registration form |

## Intranet modules

| Module | Status | Notes |
|---|---|---|
| Overview dashboard | ✅ | real counts from `/api/dashboard` |
| Cloud Folders | ✅ | folders, files, upload/download, encryption at rest |
| Linked Folder | ✅ | user shortcuts with API |
| MetaLinks | ✅ | token links, expiry, download cap, optional password |
| Web Received Files | ✅ | public submission page + staff review inbox |
| AutoFlow | ✅ | workflows with status transitions |
| Backups | ✅ | scheduled + on-demand DB and file backups, retention, restore |
| Recycle Bin | ✅ | soft delete, restore, purge with retention |
| Audit log | ✅ | filters, export, integrity verification |
| User Management | ✅ | create, suspend, reactivate, role-aware |
| System Web Page | ✅ | admin announcements and translations |
| Calendar | ✅ | events, side panel, invitations, meeting rooms |
| Emails | ✅ | SMTP send + IMAP inbox sync |
| Chat | ✅ | Socket.IO, persisted and encrypted messages |
| Video conferencing | ✅ | WebRTC signaling, LiveKit provider option |
| External Shares | ✅ | share folders with partner accounts |
| Bottom toolbar | ✅ | profile, apps, sync status, chat/video shortcuts |
| Attendance clock | ✅ | breaks, live worked time, HR corrections, exports |
| CRM, Projects, Community, Courses | ✅ | dedicated modules |
| Code of Ethics governance | ✅ | three-tier sanctions with HR clearance |
| AI assistant / matchmaking / churn | ✅ | staff-only, confidentiality-filtered |
| Data import | ✅ | spreadsheet staging, validation, duplicate control |
| Monitoring | ✅ | request IDs, error reporting, health checks |

## Extranet modules

| Module | Status | Notes |
|---|---|---|
| Shared Documents | ✅ | reads folders shared with the partner |
| My Submissions | ✅ | upload with review status |
| Shared Links | ✅ | MetaLinks on shared folders |
| Project Updates / Resources | ✅ | live content |
| Partner chat / video | ✅ | each verified company gets its own room with Grupo Global; staff see client rooms in the Intranet chat |
| Partner onboarding / KYC / KYB | ✅ | multi-step verification and NDA flow |
| Simple company registration | ✅ | 3 steps: company and contact, required documents, compliance review. No membership plan or fee asked (fees not confirmed, 17 Dec 2026); individual delegates (DNI/NIE) send only their ID and a signed delegation letter |
| One-page company profile + PDF | ✅ | `/extranet/company-profile`; member chooses what is shown; tax ID never shared |
| Member directory | ✅ | `/extranet/members`; verified members that chose to share; staff download from Organizations |
| Guest meeting links | ✅ | join a video meeting by link without an account |
| Invitation message (ES/EN) | ✅ | Organizations and investor prospects; copy or open in email; text in `docs/marketing-message.md` |

## ZYLAX (separate product suite within the platform)

| Area | Status |
|---|---|
| 29 registered modules with per-role visibility | ✅ |
| Storage: one table per record type (63 `zx_<module>_<entity>` tables), typed columns, required fields, allowed values and references enforced by the database; `zx_records` holds the shared header | ✅ |
| Leave, attendance, approvals, procurement, billing | ✅ |
| Stock, POS, invoicing and refunds | ✅ |
| GDPR coverage and encrypted secret fields | ✅ |
| Commercial quotes, orders and delivery | ✅ |
| Commercial portfolio: products and services, search, categories, prices, "How to sell" guide (arguments, needs, FAQs) | ✅ |

## Data & delivery

| Requirement | Status | Notes |
|---|---|---|
| PostgreSQL schema + migrations | ✅ | idempotent init + numbered migrations |
| Seed data | ✅ | roles, regions, users, folders, permissions, shares, demos |
| Automated tests | ✅ | 342 tests passing |
| Docker Compose | ✅ | app + PostgreSQL |
| Root launcher script | ✅ | `run.py` starts both dev servers |
| S3-compatible storage | ✅ | `STORAGE_DRIVER=s3` |
| File versioning & search | ✅ | version history and search implemented |
| GDPR export / retention / erasure | ✅ | implemented and tested |
| Off-site backups | 🟡 | local backups + retention; off-site copy pending deployment |
| India membership verification / WordPress subdomain | 🟡 | integrations scaffolded; final configuration pending |
| HTTPS / production CORS | 🟡 | HTTPS live on the Render demo; production domain pending the Plesk move |
| Final AWS/VPS deployment | ⬜ | client's Plesk VPS; steps in `docs/plesk-deployment.md` |
| GraphQL API (Technical Document §1.1) | ⬜ | REST API only; GraphQL not built (agree with the client whether it is needed) |
| AI engine as a separate Python FastAPI / PyTorch service with a vector DB (Technical Document §2.2) | 🟡 | matchmaking (cosine similarity), churn risk and the multilingual assistant are built inside the Node backend instead |
| Cloud infrastructure: Cloudflare WAF, multi-AZ cluster, multi-region DR, staging, S3 Object Lock, AWS KMS (Technical Document §3–4) | 🟡 | code supports S3/KMS/Object Lock when keys are set; the hosting chosen is a single Plesk VPS |
