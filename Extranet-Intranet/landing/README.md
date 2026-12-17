# Grupo Global — landing page

The public front page for Grupo Global Plataforma Bilateral. It leads visitors into the platform:
**Sign in** asks "Intranet or Extranet?" and opens the matching login page. **Register my company**
opens the registration form.

Static files only (HTML, CSS, JavaScript, images). There is no build step and nothing to install.

| File | What it is |
|---|---|
| `index.html` | The page (Spanish text; English comes from `app.js`) |
| `styles.css` | Look and layout, in the Grupo Global Nexus colours |
| `app.js` | Language switch, sign-in chooser, 3D globe, screen stack, module ring, scroll animations |
| `config.js` | **Where the buttons go** — the platform address |
| `assets/` | Client logo and banner (from grupoglobalplataformabilateral.com.es), platform screenshots |

## Preview on your computer

```bash
cd landing
python -m http.server 5599
# open http://localhost:5599
```

## Publish

Upload the whole `landing/` folder as the web root of the public site:

- **Plesk:** Websites & Domains → grupoglobalplataformabilateral.com.es → File Manager → `httpdocs/`.
  Upload the files there. If WordPress stays, place them in a sub-folder (for example `httpdocs/inicio/`) instead.
- **Any static host** (Render static site, Netlify, Cloudflare Pages): publish directory `landing`, no build command.

## Where the buttons go

`config.js` picks the platform address automatically:

- On `grupoglobalplataformabilateral.com.es` → `https://app.grupoglobalplataformabilateral.com.es`
- Anywhere else (preview, demo) → `https://grupo-global-ernesto-1.onrender.com`

The links it builds:

| Button | Opens |
|---|---|
| Sign in → Intranet | `/login?workspace=intranet` |
| Sign in → Extranet | `/login?workspace=extranet` |
| Register my company | `/onboarding` |
| Privacy, terms, cookies | `/legal/privacy`, `/legal/terms`, `/legal/cookies` |

## Privacy

- No cookies, no analytics, no external fonts or scripts. Nothing is sent to third parties, so the page
  needs no cookie banner.
- The only thing stored is the chosen language, kept in the visitor's own browser.

## Content

All text comes from the client's own material:
- Their websites: the Grupo Global Nexus brand and the News TV plan with its regions, formats and partner types.
- The project documents: the corridors, KYC/AML, security and the 3-step registration.

No figures, clients or contact details are invented. When the client confirms a public email or phone
number, add it to the footer in `index.html`.

## Accessibility

- Keyboard navigation and a focus trap in the sign-in dialog.
- Respects "reduce motion": no animations when the visitor's system asks for that.
- Works on phones: menu button, stacked layout, smaller globe.
