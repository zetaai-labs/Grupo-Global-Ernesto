// The invitation to join Grupo Global (client meeting, 11 Dec 2026, item 7).
// Who pays, as agreed: investors and members of the existing Grupo Global database join free;
// companies that join through the platform, use the database or seek investment choose a paid membership.
// The registration form applies the same rule (investor track and existing-partner track are free).
// Kept in English and Spanish only, because the team sends both versions together.

const TEXT = {
  en: {
    subject: 'Join Grupo Global: Solnet Intranet, Grupo Global Cashrich and Grupo Global Z Holdings',
    body: (link) => `Hello,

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
1. Open ${link}
2. Fill in the first screen (it takes about two minutes).
3. Add your documents. Our team verifies your company and sends you your access.

If you are already in our database, choose "Existing Grupo Global partner" when you register and give the name of your contact at Grupo Global. There is no fee.

Kind regards,
The Grupo Global team`,
  },
  es: {
    subject: 'Únete a Grupo Global: Solnet Intranet, Grupo Global Cashrich y Grupo Global Z Holdings',
    body: (link) => `Hola:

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
1. Abre ${link}
2. Rellena la primera pantalla (unos dos minutos).
3. Añade tus documentos. Nuestro equipo verifica tu empresa y te envía tu acceso.

Si ya estás en nuestra base de datos, elige "Socio actual de Grupo Global" al registrarte e indica el nombre de tu contacto en Grupo Global. No tiene coste.

Un saludo,
El equipo de Grupo Global`,
  },
}

/** Public registration address for this site. */
export function registrationLink(origin = window.location.origin) {
  return `${origin}/onboarding`
}

/** Subject and body of the invitation in `lang` ('en' or 'es'). */
export function inviteMessage(lang, origin) {
  const text = TEXT[lang] || TEXT.en
  return { subject: text.subject, body: text.body(registrationLink(origin)) }
}

/** A mailto: address that opens the invitation in the user's own email app. */
export function inviteMailto(lang, to = '', origin) {
  const { subject, body } = inviteMessage(lang, origin)
  return `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}
