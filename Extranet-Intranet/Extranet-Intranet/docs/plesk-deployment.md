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
```

Then: **NPM install** → **Ejecutar script** → `db:migrate` → **Reiniciar app**.
Never run `db:seed` on this server: it creates demo accounts.

## 5. First Super Administrator

**Ejecutar script** (or SSH in the `backend` folder) with `ADMIN_INITIAL_PASSWORD` set:

```
npm run admin:create -- --email <Ernesto's email> --name "Ernesto Morilla Campos" --org "Grupo Global Plataforma Bilateral (A.M.M. Servicios)" --tax-id G29837838 --country ESP
```

Confirm the legal name and tax ID with Ernesto first. After the first sign-in, change the password and set up
two-step sign-in under **Security**. Remove `ADMIN_INITIAL_PASSWORD` afterwards.

## 6. Check

- https://app.grupoglobalplataformabilateral.com.es/api/health → `{"status":"success"…}`
- https://app.grupoglobalplataformabilateral.com.es → the login page, with the 🔒
- Sign in as the admin, open **Team Chat** (live updates) and **Integrations** (what is still off)
- Investor Vault → Prospects → **Import list** with the Gatsbie Excel

## Updating later

Build the frontend again, replace `backend/public/`, upload the changed backend files,
**NPM install** if `package.json` changed, **Ejecutar script** `db:migrate`, **Reiniciar app**.
Take a database backup (Plesk **Backup y restauración**) before every update.
