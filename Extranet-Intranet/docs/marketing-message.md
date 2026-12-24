# Invitation to join Grupo Global

From the client meeting of 11 December 2026: a message announcing the chance to join Solnet Intranet, Grupo Global Cashrich and Grupo Global Z Holdings.

## Who pays

- Investors and funds: free.
- Members already in the Grupo Global database: free. When they register they choose "Existing Grupo Global partner" and name their contact at Grupo Global.
- Companies that join through the platform, use the member database or seek investment: they choose a paid membership plan when they register.

The registration form already applies these rules.

## Where to find it in the app

- **Organizations & KYC** → **Invitation message** button (top right).
- **Investor Vault** → **Prospects** → open a fund → **Invitation to join Grupo Global**. The email opens already addressed to the fund's main contact.

Both screens show the Spanish and English versions and have **Copy** and **Open in my email** buttons. Send one contact at a time; there is no mass mailing.

The text lives in `frontend/src/components/Portals/Shared/invite/inviteMessage.js`. Change it there; this page is a copy. In the app the link points to the live site's `/onboarding` page.

## Open points for Grupo Global

- The message names Cashrich and Z Holdings but does not describe them, because we have no approved description. Send one line for each if you want them described.
- No prices are quoted. Members see the plans and prices on the registration form.

## Español

**Asunto:** Únete a Grupo Global: Solnet Intranet, Grupo Global Cashrich y Grupo Global Z Holdings

```text
Hola:

Grupo Global abre su red a nuevas empresas e inversores. Con un solo registro puedes participar en Solnet Intranet, Grupo Global Cashrich y Grupo Global Z Holdings.

Qué obtienes:
- Una red verificada: revisamos cada empresa antes de darle acceso.
- Un perfil de empresa de una página, que tú controlas, para presentar tu empresa a los demás miembros.
- Un espacio privado para compartir documentos, chatear y reunirte por vídeo con Grupo Global y otros miembros.
- Acceso a oportunidades de inversión y a inversores que buscan proyectos.

Quién paga:
- Los inversores y fondos se registran gratis.
- Los miembros que ya están en la base de datos de Grupo Global se registran gratis.
- Las empresas que se unen a través de la plataforma, usan la base de datos de miembros o buscan inversión eligen un plan de membresía al registrarse.

Cómo unirte:
1. Abre https://<your-domain>/onboarding
2. Rellena la primera pantalla (unos dos minutos).
3. Añade tus documentos. Nuestro equipo verifica tu empresa y te envía tu acceso.

Si ya estás en nuestra base de datos, elige "Socio actual de Grupo Global" al registrarte e indica el nombre de tu contacto en Grupo Global. No tiene coste.

Un saludo,
El equipo de Grupo Global
```

## English

**Subject:** Join Grupo Global: Solnet Intranet, Grupo Global Cashrich and Grupo Global Z Holdings

```text
Hello,

Grupo Global is opening its network to new companies and investors. With one registration you can take part in Solnet Intranet, Grupo Global Cashrich and Grupo Global Z Holdings.

What you get:
- A verified network: every company is checked before it gets access.
- A one-page company profile that you control, to present your company to other members.
- A private workspace to share documents, chat and meet by video with Grupo Global and other members.
- Access to investment opportunities and to investors looking for projects.

Who pays:
- Investors and funds join free of charge.
- Members already in the Grupo Global database join free of charge.
- Companies that join through the platform, use the member database or look for investment choose a membership plan when they register.

How to join:
1. Open https://<your-domain>/onboarding
2. Fill in the first screen (it takes about two minutes).
3. Add your documents. Our team verifies your company and sends you your access.

If you are already in our database, choose "Existing Grupo Global partner" when you register and give the name of your contact at Grupo Global. There is no fee.

Kind regards,
The Grupo Global team
```
