# Deploying on Plesk (ProfesionalHosting)

The client's server: Plesk Obsidian 18.0.82 on AlmaLinux 10.2, subdomain
**app.grupoglobalplataformabilateral.com.es**. PostgreSQL 16, Git and Phusion Passenger are installed
(4 Dec 2026). **Node.js support is being enabled by the hosting company.** Do not start until the
Node.js icon shows on the subdomain.

One Node.js app runs everything: the backend serves the API and, with `FRONTEND_DIST`, the screens too.
Do not touch the client's other sites (belleza, doubletrade, zetaailabs, the main site) or MariaDB.

## 0. Before you start (on your laptop)

```bash
cd frontend && npm ci && npm run build        # makes frontend/dist
```

Generate the secrets once and keep them in a password manager (never in Git, chat or email):

| Setting | How to make it |
|---|---|
| `JWT_SECRET`, `WEBHOOK_SECRET` | `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `STORAGE_ENCRYPTION_KEY`, `VAULT_ENCRYPTION_KEY` | `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` |

⚠️ If the two encryption keys are lost, encrypted files and Investor Vault data can never be read again.

## 1. SSL

Subdomain → **Certificados SSL/TLS** → **Let's Encrypt** → tick the domain (and `www` if offered) → **Instalar**.
Then **Hosting y DNS → Configuración de hosting** → tick **Redirección permanente 301 de HTTP a HTTPS**.

## 2. Database

Subdomain → **Bases de datos** → **Añadir base de datos**:
- Type: **PostgreSQL** (not MariaDB)
- Name: `grupo_global`, user `grupo_global`, a strong password (letters and digits)

`DATABASE_URL` is then `postgres://grupo_global:<password>@localhost:5432/grupo_global`.

## 3. Upload the code

Into the subdomain folder (e.g. `/app.grupoglobalplataformabilateral.com.es/`), by FTP or SSH (`git clone`):
- the whole `backend/` folder **without** `node_modules/`, `storage/` and any `.env` file
- `frontend/dist/` copied **into** `backend/public/` (so the screens sit inside the app folder)

## 4. Node.js app

Subdomain → **Node.js** → **Habilitar Node.js**:

| Field | Value |
|---|---|
| Node.js version | 20 or newer (the newest offered) |
| Modo de la aplicación | `production` |
| Raíz de la aplicación | `/app.grupoglobalplataformabilateral.com.es/backend` |
| Raíz del documento | `/app.grupoglobalplataformabilateral.com.es/backend/public` |
| Archivo de inicio de la aplicación | `server.js` |

**Variables de entorno personalizadas** (only these to start; add the others later from `backend/.env.example`):

```
NODE_ENV=production
DATABASE_URL=postgres://grupo_global:<password>@localhost:5432/grupo_global
JWT_SECRET=<generated>
WEBHOOK_SECRET=<generated>
STORAGE_ENCRYPTION_KEY=<generated>
VAULT_ENCRYPTION_KEY=<generated>
FRONTEND_ORIGIN=https://app.grupoglobalplataformabilateral.com.es
FRONTEND_DIST=public
TRUST_PROXY_HOPS=1
WEBAUTHN_RP_ID=app.grupoglobalplataformabilateral.com.es
MFA_ENFORCE=true
```

`MFA_ENFORCE=true` makes two-step sign-in compulsory for Super Admin, Tech Admin, HR and Finance
(Schema Document §4.2, Technical Spec §3.1). Never leave it off on the live server.

**Sign in with Google / Microsoft / LinkedIn (optional, can be added any time).** Each button appears on the
sign-in page only once its keys are set. Add `OAUTH_PUBLIC_URL=https://app.grupoglobalplataformabilateral.com.es`, then:

| Provider | Where to create the app | Callback address to register | Settings |
|---|---|---|---|
| Google | Google Cloud Console → APIs & Services → Credentials → OAuth client (Web) | `…/api/auth/oidc/google/callback` | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |
| Microsoft | Entra admin center → App registrations (accounts in any directory + personal) | `…/api/auth/oidc/microsoft/callback` | `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET` |
| LinkedIn | LinkedIn Developers → app → "Sign In with LinkedIn using OpenID Connect" | `…/api/auth/oidc/linkedin/callback` | `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET` |

Only people who already have an account can sign in this way (matched by a verified email); nobody gets an
account from Google, Microsoft or LinkedIn alone. For Microsoft, add the optional claim `xms_edov` in the app's
token configuration, and put Grupo Global's own tenant ID in `MICROSOFT_TRUSTED_TENANTS`.

Google sign-in already has a client (project "Grupo Global"). Add the new callback
`https://app.grupoglobalplataformabilateral.com.es/api/auth/oidc/google/callback` and the origin
`https://app.grupoglobalplataformabilateral.com.es` to it (Google Cloud → Google Auth Platform → Clients → Grupo Global Web),
and reuse its `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`.

**Email (password resets, invitations, invoices).** The client's mail runs on this same hosting (Roundcube webmail,
server `mail.grupoglobalplataformabilateral.com.es`). Use one of these:

| Option | Settings |
|---|---|
| A. The client's own mail server (simplest here) | Create a mailbox `no-reply@grupoglobalplataformabilateral.com.es` in Plesk → Correo. Then `SMTP_HOST=mail.grupoglobalplataformabilateral.com.es`, `SMTP_PORT=587`, `SMTP_USER=no-reply@grupoglobalplataformabilateral.com.es`, `SMTP_PASS=<mailbox password>`, `MAIL_FROM=no-reply@grupoglobalplataformabilateral.com.es` |
| B. Resend (better delivery) | The domain is added in Resend (EU region). Once its 4 DNS records are in and it shows **Verified**: `RESEND_API_KEY=<key>`, `MAIL_FROM=no-reply@grupoglobalplataformabilateral.com.es`. Resend takes priority over SMTP when both are set. |

The domain already has SPF (`ip4:185.68.111.108 include:spf.profesionalhosting.com -all`) and DMARC
(`p=quarantine`, strict). Do not add a second SPF or DMARC record.

**Support and privacy addresses.** They have no default on purpose (an address on a domain the client does not own would
send members' messages to a stranger). Set them to mailboxes that exist on this server:
`SUPPORT_EMAIL`, `PRIVACY_CONTACT_EMAIL` (and optionally `SUPPORT_PHONE`, `SUPPORT_HOURS`).
Until `SUPPORT_EMAIL` is set, the sign-in page hides "Contact Support" and requests stay inside the platform.

**Company inbox (Emails → Inbox, optional).** Connect the mailbox the client chooses, read over IMAP:
`IMAP_HOST=mail.grupoglobalplataformabilateral.com.es`, `IMAP_PORT=993`, `IMAP_SECURE=true`, `IMAP_USER=<mailbox>`,
`IMAP_PASS=<password>`.

**Files.** On this server, uploads and backups stay on its own disk (`backend/storage/`), which survives restarts.
Include that folder in the Plesk backup. S3 (`STORAGE_DRIVER=s3`) can be added later; it is not needed to launch.

Then: **NPM install** → **Ejecutar script** → `db:migrate` → **Reiniciar app**.
Never run `db:seed` on this server: it creates demo accounts.

## 5. First Super Administrator

**Ejecutar script** (or SSH in the `backend` folder) with `ADMIN_INITIAL_PASSWORD` set:

```
npm run admin:create -- --email <Ernesto's email> --name "Ernesto Morilla Campos" --org "Grupo Global Plataforma Bilateral (A.M.M. Servicios)" --tax-id G29837838 --country ESP
```

Confirm the legal name and tax ID with Ernesto first. On the first sign-in the platform forces two-step
sign-in setup (authenticator app or security key) before anything else opens. Then change the password under
**Security**. Remove `ADMIN_INITIAL_PASSWORD` afterwards.

## 6. Check

- https://app.grupoglobalplataformabilateral.com.es/api/health → `{"status":"success"…}`
- https://app.grupoglobalplataformabilateral.com.es → the login page, with the 🔒
- Sign in as the admin, open **Team Chat** (live updates) and **Integrations** (what is still off)
- **Forgot password?** on the login page with a real staff email: the reset email arrives and its link opens this site
- Investor Vault → Prospects → **Import list** with the Gatsbie Excel (`investor_matches_200_results.xlsx`).
  Or by SSH in the `backend` folder: `npm run prospects:import -- --file /path/investor_matches_200_results.xlsx`.
  Running it again updates the same firms; it never duplicates them. Delete the uploaded Excel from the server afterwards.

## Updating later

Build the frontend again, replace `backend/public/`, upload the changed backend files,
**NPM install** if `package.json` changed, **Ejecutar script** `db:migrate`, **Reiniciar app**.
Take a database backup (Plesk **Backup y restauración**) before every update.
