# Global Group Platform — Testing Guide

Thanks for helping test. This guide gets the platform running on your computer, gives you test accounts,
and lists what to check. Tick each box as you go and note anything that looks wrong (template at the end).

The platform has two sides:
- **Intranet** — for Grupo Global staff (admin, HR, finance, managers, employees).
- **Extranet** — for outside companies (partners, customers, suppliers, investors).

Signing in starts on the **entry page** (`/access`): you pick Intranet or Extranet and your region, then
reach the login page. What you see after signing in depends on the account's role.

---

## 1. Run it on your computer

### Easiest: Docker

You need [Docker Desktop](https://www.docker.com/products/docker-desktop/) installed and running.

```bash
git clone <repo-url>
cd <repo>/Extranet-Intranet
```

Start everything (pick any values for the three settings; `SEED_USER_PASSWORD` becomes the password of every test account):

**Mac / Linux / Git Bash**
```bash
JWT_SECRET=test-secret-123456789 SEED_USER_PASSWORD=Demo@12345 DB_PASSWORD=testdb123 docker compose up --build
```

**Windows PowerShell**
```powershell
$env:JWT_SECRET="test-secret-123456789"; $env:SEED_USER_PASSWORD="Demo@12345"; $env:DB_PASSWORD="testdb123"; docker compose up --build
```

The first start takes a few minutes. When the log shows the backend listening, open:

**http://localhost:5173**

To stop: `Ctrl+C`, then `docker compose down`. To start again with fresh data: `docker compose down -v` first.

### Without Docker

You need Node.js 20+ and PostgreSQL 16. Then:

```bash
cd Extranet-Intranet/backend
cp .env.example .env      # fill DATABASE_URL, JWT_SECRET, SEED_USER_PASSWORD
npm install
npm run db:init
npm run db:seed
npm run dev               # backend on http://localhost:5000

# in a second terminal
cd Extranet-Intranet/frontend
npm install
npm run dev               # open the address it prints (usually http://localhost:5173)
```

---

## 2. Test accounts

All passwords are the `SEED_USER_PASSWORD` you chose (e.g. `Demo@12345`). These accounts exist only in your
local test database — never on the live site.

| Role | Email | Side | Name shown |
|---|---|---|---|
| Super Admin | admin@gmail.com | Intranet | Ernesto Morilla Campos |
| Tech Admin | techadmin@gmail.com | Intranet | Chaitanya Rana |
| HR | hr@gmail.com | Intranet | Laura Gómez |
| Finance | finance@gmail.com | Intranet | Sofía Navarro |
| Manager | manager@gmail.com | Intranet | Rahul Sharma |
| Employee | employee@gmail.com | Intranet | Wade Warren |
| Partner | partner@gmail.com | Extranet | Vikas Metal Works |
| Customer | customer@gmail.com | Extranet | Iberia Retail S.L. |
| Supplier | supplier@gmail.com | Extranet | Mumbai Textiles Pvt. Ltd. |
| Investor | investor@gmail.com | Extranet | Atlas Gulf Capital |

Tip: use a normal window for one account and a private/incognito window for a second, so you can test
chat and sharing between two people at once.

---

## 3. What to test

### A. Entry page, login and security
- [ ] On the home page click **Sign In** — the entry page (`/access`) opens with two cards: **Intranet** (staff) and **Extranet** (outside companies).
- [ ] Pick a card and a region (Intranet: Spain, Europe, India, Global; Extranet: Spain & EU, India, UAE/Dubai, Latin America, USA & Canada, Morocco, Africa, Other countries) → **Continue to sign in**.
- [ ] The login page shows your choice (e.g. "Extranet · India") with a **Change** link back to the entry page. Your choice is remembered after a refresh.
- [ ] Intranet login shows **Company SSO, Google, Microsoft** buttons and no "Register your company" (staff accounts are created by admin).
- [ ] Extranet login shows **Google, Microsoft, LinkedIn** buttons and **Register your company**.
- [ ] Register link from the Extranet entry page pre-fills the country of the chosen region.
- [ ] Clicking a Google / Microsoft / LinkedIn button in test mode: these need real keys, so expect a provider error page or a "not set up" message — note what you see. (Only accounts that already exist can sign in this way; one outside login per account.)
- [ ] Sign in with each account above. Each lands on its own dashboard.
- [ ] As **admin@gmail.com**: **Switch to Extranet** (bottom of the sidebar) opens the Extranet ("Admin view"), and **Switch to Intranet** brings you back. No 403 page.
- [ ] As a staff account that is not admin (e.g. employee), pick **Extranet** on the entry page and sign in — you land on the Intranet, not on a 403 page.
- [ ] Wrong password shows an error, not a crash.
- [ ] Several wrong passwords in a row get temporarily blocked.
- [ ] **Forgot Password?** opens the reset screen.
- [ ] Sign out, then press the browser Back button — you must not see private pages.
- [ ] Signed in as Employee, type `http://localhost:5173/intranet/user-management` in the address bar — access must be refused.
- [ ] Signed in as Customer, try any `/intranet/...` address — access must be refused.
- [ ] **Security (MFA)** page: set up two-step sign-in with an authenticator app (Google Authenticator, Microsoft Authenticator), sign out, sign in again — it asks for the 6-digit code.

### B. Look and feel
- [ ] Switch language (top bar): English, Español, العربية, Русский, Français, हिन्दी. Text changes; Arabic reads right-to-left; Hindi letters join properly (no gaps inside words).
- [ ] Switch dark / light mode (sun/moon button). Every page stays readable — no white boxes with light text.
- [ ] Open on a phone (or shrink the browser to phone width). Menus fit, nothing runs off the side.
- [ ] Sidebar: the **More** groups open and close and remember their state after refresh.

### C. New company registration (the customer journey)
1. [ ] Signed out, on the login page click **Register your company**.
2. [ ] Fill the form (any test company; pick a membership plan) and submit. You see a confirmation.
3. [ ] Sign in as **admin@gmail.com** → **Organizations & KYC** → find your company → **Approve**.
4. [ ] Because email is not set up in test mode, the screen shows a **set-password link**. Open it in a private window and set a password.
5. [ ] Sign in as the new company. You are asked to accept the NDA, then reach the Extranet.
6. [ ] **Billing** shows the first membership invoice ("pay by bank transfer" — card payments are off in test mode).
7. [ ] Repeat with another company and **Reject** it — it must not be able to sign in.

### D. Intranet — sign in as admin@gmail.com unless noted
- [ ] **Overview**: 4 number tiles, top 3 to-dos, recent activity in plain words.
- [ ] **Cloud Folders**: create a folder, upload a file, download it, rename, delete.
- [ ] **Recycle Bin**: the deleted file is there; restore it.
- [ ] **MetaLinks / External Shares**: create a share link, open it in a private window.
- [ ] **Web Received Files**: send a file through the public upload link; it arrives in the inbox.
- [ ] **Team Chat**: send a message as admin; sign in as employee in a private window — it appears live.
- [ ] **Video Conferencing**: start a meeting room (video needs the video service configured; note what you see).
- [ ] **Calendar**: create an event; it appears on the calendar.
- [ ] **CRM Pipeline**: add a contact/deal, move it to another stage.
- [ ] **Commercial**: create a quote, send it.
- [ ] **Billing** (admin or finance@gmail.com): invoices list, open one, download the PDF.
- [ ] **Projects & Programs**: create a project, add a milestone.
- [ ] **Investor Vault** (admin only): open a deal room; **Prospects → Import list** with an Excel file.
- [ ] **Investor Vault → Prospects**: the tab shows the number of prospects. Sections at the top (All, Ready to contact, Needs checking, Verified, In progress, Not interested) each show a count and filter the list.
- [ ] Prospects list shows 20 per page with **Previous / Next** and page numbers; "Per page" switches to 50. "Showing 1–20 of …" is correct.
- [ ] Search, category, score and sort work; **More filters** opens stage, verification, amount, sector, region; **Clear filters** resets all.
- [ ] **Investor spaces** (Prospects): the bar at the top shows All spaces, Defense & Aerospace, Climate & Energy, Healthcare & Biotech, LatAm & Iberia, each with a count. **Import list** → choose a space → the funds appear in that space. In a fund's side panel, click a space to add or remove it (a fund can be in several).
- [ ] Click a prospect — details open in a side panel; **Escape** or clicking outside closes it. Change its stage, add a note, mark it verified.
- [ ] **Grupo Global Gatsbie** (admin): tiles at the top; tabs Waiting for approval / Members with access / Refused or removed / Entry log. Approve a waiting request (see section E), refuse one with a note, remove access from a member.
- [ ] Admin can click **Open Grupo Global Gatsbie** directly — it opens the Gatsbie site in a new tab, and the visit shows in the **Entry log**.
- [ ] **ZYLAX Suite**: open several modules (onboarding, attendance, fleet, reports…) — each loads without errors.
- [ ] **Courses & Events**: open a course, finish it, get the certificate.
- [ ] **AutoFlow**: create a simple workflow / approval request; approve it as the other user.
- [ ] **User Management** (admin or hr@gmail.com): create a user, change role, suspend, reactivate.
- [ ] **Audit Log**: the actions you just did are listed.
- [ ] **Ethics & Compliance**: read the code of ethics; admin can issue a warning.
- [ ] **Privacy (GDPR)**: download my data; consent settings.
- [ ] **Clock in** button (top bar): clock in and out; it shows in attendance.
- [ ] **Ask us** (bottom-right assistant): ask a question (answers need the AI key; note what you see).

### E. Extranet — sign in as partner / customer / supplier / investor
- [ ] **Overview** shows only that company's information.
- [ ] **Quotes & Orders** (customer, partner): see the quote sent from the intranet; accept it.
- [ ] **Billing**: invoices for that company only.
- [ ] **Shared Documents**: only folders shared with that company are visible.
- [ ] **My Submissions**: upload a document.
- [ ] **Team Chat**: the company's support channel works with admin.
- [ ] **Required Training**: complete a course.
- [ ] **Investor Vault** (investor only): deal rooms visible after accepting the NDA.
- [ ] **Vault PDF watermark** (investor): download a PDF from a deal room. Every page shows a light diagonal "CONFIDENTIAL · your name · email · date" and a footer "Confidential copy for … · Do not share". The same file downloaded as admin has **no** watermark.
- [ ] **Vault copy protection**: opening very many vault pages or downloading more than 20 files in 15 minutes is stopped with the message "Too many Investor Vault requests in a short time… Try again in 15 minutes.", and admin gets a security alert in notifications. Admin is never stopped.
- [ ] **Grupo Global Gatsbie** (any extranet or intranet user): the page explains the 3 steps. Write a reason and **Send request** → status shows "Waiting for approval", admin gets a notification.
- [ ] After admin approves: you get a notification, the page shows **Open Grupo Global Gatsbie**, and it opens the Gatsbie site in a new tab. Before approval, there is no way in.
- [ ] After admin refuses (with a note) or removes access: you see the note and can no longer enter.
- [ ] Customer must **not** see supplier or other customers' data, and vice versa.

### F. Things that are expected to be off in test mode (not bugs)
- Emails are not sent (no mail server) — links are shown on screen instead.
- Card / PayPal payments (no keys) — bank transfer is shown instead.
- Video calls, AI assistant answers, SSO, cloud storage — need keys added on the live server.
- Google / Microsoft / LinkedIn sign-in — needs each provider's app keys on the live server.
- Gatsbie opens the Gatsbie website; what members do **inside** Gatsbie is not tracked (that needs an API from Gatsbie's owner).
- The **Integrations** page (admin) lists exactly what is on and off.

---

## 4. Reporting a problem

For each problem, send:

```
Title:        short description
Account:      which email / role
Page:         address in the browser bar
Steps:        1. … 2. … 3. …
Expected:     what should happen
Actual:       what happened
Screenshot:   attach (and, if possible, a browser console screenshot: F12 → Console)
Browser/OS:   e.g. Chrome 131 on Windows 11, Safari on iPhone
Severity:     Blocker / Major / Minor / Cosmetic
```

**Severity guide**
- **Blocker** — cannot sign in, page crashes, data lost, someone sees data they should not.
- **Major** — a feature does not work, but there is a workaround.
- **Minor** — works, but something is wrong or confusing.
- **Cosmetic** — spelling, alignment, colours.

Anything where one company can see another company's data, or a role reaches a page it should not, is always a **Blocker**.
