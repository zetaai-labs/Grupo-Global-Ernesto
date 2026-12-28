// "Curso de conocimientos bilaterales" (Ernesto, 21 Dec 2026): his PDF turned into three platform courses,
// one per language (Spanish, English, Arabic). Text copied from the PDF; the Arabic was retyped from the
// rendered pages because the PDF's text layer splits Arabic letters.
// Each lesson: title, description, content and "In practice". The 3 questions of each lesson go into the
// course quiz (18 questions, prefixed with the lesson number). `answer` is the 0-based correct option.

const LANGUAGES = {
  es: {
    labels: { who: 'Dirigido a', duration: 'Duración estimada', requirements: 'Requisitos', end: 'Al terminar', practice: 'En la práctica', lesson: 'Lección' },
    title: 'Conocimientos bilaterales Grupo Global: intranet y extranet por buen camino',
    short: 'Aprende el fundamento de los conocimientos bilaterales y cómo trabajar bien en la intranet y la extranet de Grupo Global, llevando el sistema de Grupo Global Gatsbie y Grupo Global Z iLabs con transparencia absoluta y principio antifraude.',
    long: 'Este curso forma a las personas de nuestra plataforma en una manera común de trabajar: compartir conocimiento en las dos direcciones, cuidar la casa interna (intranet), abrir la puerta segura hacia fuera (extranet), fortalecer la comunidad de Grupo Global Gatsbie y aprovechar la tecnología de Grupo Global Z iLabs. Cada lección trae su contenido claro y preguntas de comprobación, para que todo el equipo avance por buen camino, con orden, confianza y transparencia absoluta.',
    who: 'Personas del equipo y de la comunidad que usan nuestra plataforma',
    duration: '6 lecciones · unos 60-90 minutos en total',
    requirements: 'Ninguno. Solo ganas de aprender y de trabajar en equipo',
    end: 'Sabrás qué es el conocimiento bilateral, cómo usar intranet y extranet, y cómo llevar el sistema Gatsbie y Z iLabs con transparencia',
    lessons: [
      {
        title: 'El fundamento: conocimientos bilaterales',
        description: 'Qué significa compartir conocimiento en las dos direcciones y por qué es el fundamento de Grupo Global.',
        content: [
          'El conocimiento bilateral es un puente con dos sentidos: cada persona aporta lo que sabe y recibe lo que la otra parte sabe. Nadie es solo emisor ni solo receptor. Cuando una parte enseña su mercado, su cultura o su forma de trabajar, y la otra responde con su experiencia, su tecnología o sus contactos, las dos crecen a la vez.',
          'Este fundamento sostiene todo nuestro sistema. La intranet guarda y ordena lo que aprendemos dentro; la extranet lo comparte con seguridad hacia fuera; la comunidad de Grupo Global Gatsbie conecta a las personas, y Grupo Global Z iLabs pone la tecnología para que ese intercambio sea rápido y claro.',
        ],
        practice: [
          'Escucha primero: entiende qué necesita la otra parte antes de proponer.',
          'Comparte con claridad: documentos ordenados, títulos claros y fechas.',
          'Responde en los dos sentidos: cada aportación merece respuesta y seguimiento.',
          'Deja constancia: lo aprendido se guarda en la plataforma para todo el equipo.',
        ],
        questions: [
          { question: '¿Qué es el conocimiento bilateral?', options: ['Guardar la información solo para uno mismo', 'Compartir conocimiento en las dos direcciones, aportando y recibiendo', 'Enviar mensajes sin esperar respuesta'], answer: 1 },
          { question: '¿Qué hace cada parte en un puente bilateral?', options: ['Una enseña y la otra solo escucha', 'Las dos aportan y las dos aprenden', 'Ninguna comparte nada'], answer: 1 },
          { question: '¿Dónde se guarda lo aprendido para el equipo?', options: ['En la plataforma, ordenado y con constancia', 'Solo en la memoria de cada persona', 'En papeles sueltos sin fecha'], answer: 0 },
        ],
      },
      {
        title: 'La intranet: nuestra casa interna ordenada',
        description: 'Cómo usar la intranet para que el equipo trabaje ordenado, informado y por buen camino.',
        content: [
          'La intranet es nuestra casa interna: el espacio privado donde el equipo guarda documentos, tareas, calendarios y avisos. Una casa ordenada ahorra tiempo y evita errores: cada documento en su sitio, con título claro, fecha y responsable.',
          'En la intranet cada persona sabe qué le toca, qué se ha decidido y dónde está la última versión de cada documento. Lo interno se queda dentro: datos del equipo, borradores y gestión diaria no salen fuera sin autorización.',
        ],
        practice: [
          'Sube cada documento a su carpeta, con título claro y fecha.',
          'Usa siempre la última versión y avisa al equipo de los cambios.',
          'Revisa tus tareas y avisos cada día al empezar.',
          'Cuida tu acceso: contraseña segura y nunca compartida.',
        ],
        questions: [
          { question: '¿Qué es la intranet?', options: ['El espacio privado interno del equipo', 'Una página pública para todo el mundo', 'Un correo personal'], answer: 0 },
          { question: '¿Cómo se guarda un documento en la intranet?', options: ['Sin título y en cualquier sitio', 'En su carpeta, con título claro, fecha y responsable', 'Solo en el ordenador de una persona'], answer: 1 },
          { question: '¿Qué se hace con la información interna?', options: ['Se publica fuera sin avisar', 'Se comparte con cualquiera', 'Se queda dentro y solo sale con autorización'], answer: 2 },
        ],
      },
      {
        title: 'La extranet: la puerta segura hacia fuera',
        description: 'Cómo compartir con personas de fuera de forma segura, ordenada y profesional.',
        content: [
          'La extranet es la puerta segura de nuestra casa: un espacio controlado donde compartimos con personas autorizadas de fuera —colaboradores, empresas e inversores— solo lo que deben ver, ni más ni menos.',
          'Cada persona externa entra con su propio acceso y ve únicamente su zona. Así presentamos documentos, cursos y propuestas con imagen profesional, y sabemos quién ha recibido qué y cuándo.',
        ],
        practice: [
          'Antes de compartir, revisa que el documento sea la versión final y limpia.',
          'Da acceso solo a quien lo necesita y solo a su zona.',
          'Nunca compartas datos personales ni documentos internos por la extranet.',
          'Registra cada envío: qué, a quién y cuándo.',
        ],
        questions: [
          { question: '¿Para qué sirve la extranet?', options: ['Para compartir de forma segura con personas autorizadas de fuera', 'Para guardar borradores internos', 'Para publicar todo sin control'], answer: 0 },
          { question: '¿Qué ve cada persona externa?', options: ['Toda la intranet', 'Solo su zona autorizada', 'Los datos personales del equipo'], answer: 1 },
          { question: 'Antes de compartir un documento fuera, hay que…', options: ['Enviarlo sin revisarlo', 'Revisar que sea la versión final y limpia', 'Quitarle el título'], answer: 1 },
        ],
      },
      {
        title: 'Grupo Global Gatsbie: la comunidad que conecta',
        description: 'Cómo llevar el sistema de Grupo Global Gatsbie fortaleciendo la comunidad cada día.',
        content: [
          'Grupo Global Gatsbie es nuestra comunidad: el lugar donde las personas se conocen, comparten conocimiento bilateral y nacen las oportunidades. Una comunidad fuerte se impulsa cada día con contenido de valor, buena acogida y seguimiento cercano.',
          'Estamos impulsando la comunidad: cada publicación, cada respuesta y cada nuevo miembro suma. Presentamos nuestra intranet y extranet como ventaja central, porque quien entra en la comunidad encuentra orden, formación y un equipo que responde.',
        ],
        practice: [
          'Da la bienvenida a cada persona nueva y preséntale la comunidad.',
          'Publica contenido útil y positivo, con regularidad.',
          'Responde a los mensajes y haz seguimiento de cada interés.',
          'Invita a conocer la plataforma y sus cursos, como este.',
        ],
        questions: [
          { question: '¿Qué es Grupo Global Gatsbie para nosotros?', options: ['Nuestra comunidad que conecta personas', 'Un archivo cerrado', 'Un programa de contabilidad'], answer: 0 },
          { question: '¿Cómo se fortalece la comunidad?', options: ['Sin publicar nunca', 'Con contenido de valor, buena acogida y seguimiento', 'Ignorando los mensajes'], answer: 1 },
          { question: '¿Qué ventaja central presentamos en la comunidad?', options: ['Nuestra intranet y extranet ordenadas', 'El desorden interno', 'Ninguna ventaja'], answer: 0 },
        ],
      },
      {
        title: 'Grupo Global Z iLabs: tecnología al servicio del equipo',
        description: 'Cómo llevar el sistema de Grupo Global Z iLabs para que la plataforma avance por buen camino.',
        content: [
          'Grupo Global Z iLabs es nuestro brazo tecnológico: el equipo que construye y cuida la plataforma para que la intranet, la extranet y los cursos funcionen bien cada día. La tecnología está al servicio de las personas, no al revés.',
          'Llevar bien este sistema significa probar antes de publicar, avisar de los fallos con claridad, pedir mejoras con ejemplos concretos y respetar los accesos y la seguridad que marca el equipo técnico.',
        ],
        practice: [
          'Prueba cada novedad y comunica qué funciona y qué hay que ajustar.',
          'Describe los fallos con capturas y pasos claros, sin prisas ni reproches.',
          'Nunca compartas contraseñas principales por mensaje o correo.',
          'Propón mejoras pensando en quien usa la plataforma cada día.',
        ],
        questions: [
          { question: '¿Qué es Grupo Global Z iLabs?', options: ['Nuestro brazo tecnológico de la plataforma', 'Una comunidad de ocio', 'Un banco'], answer: 0 },
          { question: 'Antes de publicar una novedad, hay que…', options: ['Publicarla sin probar', 'Probarla y comunicar el resultado', 'Ocultarla al equipo'], answer: 1 },
          { question: '¿Qué nunca se comparte por mensaje o correo?', options: ['Un saludo', 'Las contraseñas principales', 'El título de un curso'], answer: 1 },
        ],
      },
      {
        title: 'Transparencia absoluta y principio antifraude',
        description: 'Nuestro principio por delante de todo: decir la verdad, verificar y dejar constancia.',
        content: [
          'Grupo Global Plataforma Bilateral actúa con transparencia absoluta y principio antifraude por delante de todo. Eso significa decir solo lo que es verdad y está verificado, sin inventar cifras, nombres ni respaldos, y corregir con claridad cualquier error.',
          'La confianza es nuestro mayor activo: cada documento que sale fuera va limpio y revisado, cada dato se puede comprobar y cada compromiso queda registrado en la plataforma. Así la intranet, la extranet, Gatsbie y Z iLabs avanzan por buen camino.',
        ],
        practice: [
          'Verifica nombres, fechas y datos antes de enviar o publicar.',
          'Si algo no está confirmado, dilo así, sin adornarlo.',
          'Protege los datos personales: solo se comparten si es necesario y con autorización.',
          'Deja constancia escrita de acuerdos y envíos importantes.',
        ],
        questions: [
          { question: '¿Cuál es nuestro principio por delante de todo?', options: ['Transparencia absoluta y principio antifraude', 'Prometer sin verificar', 'Ocultar los errores'], answer: 0 },
          { question: 'Si un dato no está confirmado, ¿qué hacemos?', options: ['Inventarlo para quedar bien', 'Decirlo así, sin adornarlo', 'Publicarlo igual'], answer: 1 },
          { question: '¿Cómo salen los documentos hacia fuera?', options: ['Limpios, revisados y verificables', 'Con datos internos sin revisar', 'Sin título ni fecha'], answer: 0 },
        ],
      },
    ],
  },

  en: {
    labels: { who: 'Who it is for', duration: 'Estimated duration', requirements: 'Requirements', end: 'By the end', practice: 'In practice', lesson: 'Lesson' },
    title: 'Grupo Global Bilateral Knowledge: intranet and extranet on the right track',
    short: 'Learn the foundation of bilateral knowledge and how to work well in the Grupo Global intranet and extranet, carrying the Grupo Global Gatsbie and Grupo Global Z iLabs system with absolute transparency and an anti-fraud principle.',
    long: 'This course trains the people on our platform in a shared way of working: sharing knowledge in both directions, caring for our internal home (intranet), opening the secure door to the outside (extranet), strengthening the Grupo Global Gatsbie community and making the most of Grupo Global Z iLabs technology. Each lesson brings clear content and check questions, so the whole team moves forward on the right track, with order, trust and absolute transparency.',
    who: 'Team and community members who use our platform',
    duration: '6 lessons · about 60-90 minutes in total',
    requirements: 'None. Just willingness to learn and work as a team',
    end: 'You will know what bilateral knowledge is, how to use the intranet and extranet, and how to carry the Gatsbie and Z iLabs system with transparency',
    lessons: [
      {
        title: 'The foundation: bilateral knowledge',
        description: 'What sharing knowledge in both directions means, and why it is the foundation of Grupo Global.',
        content: [
          'Bilateral knowledge is a two-way bridge: each person contributes what they know and receives what the other side knows. Nobody is only a sender or only a receiver. When one side teaches its market, culture or way of working, and the other responds with its experience, technology or contacts, both grow at the same time.',
          'This foundation supports our whole system. The intranet stores and organises what we learn inside; the extranet shares it securely with the outside; the Grupo Global Gatsbie community connects people, and Grupo Global Z iLabs provides the technology so that exchange is fast and clear.',
        ],
        practice: [
          'Listen first: understand what the other side needs before proposing.',
          'Share clearly: tidy documents, clear titles and dates.',
          'Respond both ways: every contribution deserves a reply and follow-up.',
          'Keep a record: what is learned is saved on the platform for the whole team.',
        ],
        questions: [
          { question: 'What is bilateral knowledge?', options: ['Keeping information only for yourself', 'Sharing knowledge in both directions, giving and receiving', 'Sending messages without expecting a reply'], answer: 1 },
          { question: 'What does each side do on a bilateral bridge?', options: ['One teaches and the other only listens', 'Both contribute and both learn', 'Neither shares anything'], answer: 1 },
          { question: 'Where is what we learn kept for the team?', options: ['On the platform, organised and on record', "Only in each person's memory", 'On loose papers with no date'], answer: 0 },
        ],
      },
      {
        title: 'The intranet: our tidy internal home',
        description: 'How to use the intranet so the team works in an organised, informed way, on the right track.',
        content: [
          'The intranet is our internal home: the private space where the team keeps documents, tasks, calendars and notices. A tidy home saves time and prevents mistakes: every document in its place, with a clear title, date and owner.',
          'On the intranet, each person knows what is theirs to do, what has been decided and where the latest version of each document is. Internal matters stay inside: team data, drafts and daily management do not go outside without authorisation.',
        ],
        practice: [
          'Upload each document to its folder, with a clear title and date.',
          'Always use the latest version and tell the team about changes.',
          'Check your tasks and notices every day when you start.',
          'Protect your access: a secure password, never shared.',
        ],
        questions: [
          { question: 'What is the intranet?', options: ["The team's private internal space", 'A public page for everyone', 'A personal email'], answer: 0 },
          { question: 'How is a document kept on the intranet?', options: ['With no title, anywhere', 'In its folder, with a clear title, date and owner', "Only on one person's computer"], answer: 1 },
          { question: 'What happens to internal information?', options: ['It is published outside without notice', 'It is shared with anyone', 'It stays inside and only goes out with authorisation'], answer: 2 },
        ],
      },
      {
        title: 'The extranet: the secure door to the outside',
        description: 'How to share with people outside in a secure, organised and professional way.',
        content: [
          'The extranet is the secure door of our home: a controlled space where we share with authorised people outside —partners, companies and investors— only what they should see, no more and no less.',
          'Each external person signs in with their own access and sees only their area. That way we present documents, courses and proposals with a professional image, and we know who received what, and when.',
        ],
        practice: [
          'Before sharing, check the document is the final, clean version.',
          'Give access only to those who need it, and only to their area.',
          'Never share personal data or internal documents through the extranet.',
          'Record every send: what, to whom and when.',
        ],
        questions: [
          { question: 'What is the extranet for?', options: ['Sharing securely with authorised people outside', 'Keeping internal drafts', 'Publishing everything with no control'], answer: 0 },
          { question: 'What does each external person see?', options: ['The whole intranet', 'Only their authorised area', "The team's personal data"], answer: 1 },
          { question: 'Before sharing a document outside, we must…', options: ['Send it without checking it', 'Check it is the final, clean version', 'Remove its title'], answer: 1 },
        ],
      },
      {
        title: 'Grupo Global Gatsbie: the community that connects',
        description: 'How to carry the Grupo Global Gatsbie system, strengthening the community every day.',
        content: [
          'Grupo Global Gatsbie is our community: the place where people meet, share bilateral knowledge and opportunities are born. A strong community is driven every day with valuable content, a warm welcome and close follow-up.',
          'We are driving the community forward: every post, every reply and every new member counts. We present our intranet and extranet as a central advantage, because whoever joins the community finds order, training and a team that responds.',
        ],
        practice: [
          'Welcome each new person and introduce them to the community.',
          'Publish useful, positive content regularly.',
          'Reply to messages and follow up on every interest.',
          'Invite people to discover the platform and its courses, like this one.',
        ],
        questions: [
          { question: 'What is Grupo Global Gatsbie for us?', options: ['Our community that connects people', 'A closed archive', 'An accounting program'], answer: 0 },
          { question: 'How is the community strengthened?', options: ['By never posting', 'With valuable content, a warm welcome and follow-up', 'By ignoring messages'], answer: 1 },
          { question: 'What central advantage do we present in the community?', options: ['Our organised intranet and extranet', 'Internal disorder', 'No advantage at all'], answer: 0 },
        ],
      },
      {
        title: "Grupo Global Z iLabs: technology at the team's service",
        description: 'How to carry the Grupo Global Z iLabs system so the platform stays on the right track.',
        content: [
          'Grupo Global Z iLabs is our technology arm: the team that builds and cares for the platform so the intranet, the extranet and the courses work well every day. Technology is at the service of people, not the other way round.',
          'Carrying this system well means testing before publishing, reporting faults clearly, asking for improvements with concrete examples and respecting the access and security set by the technical team.',
        ],
        practice: [
          'Test every new feature and communicate what works and what needs adjusting.',
          'Describe faults with screenshots and clear steps, calmly and without blame.',
          'Never share main passwords by message or email.',
          'Suggest improvements thinking of the people who use the platform daily.',
        ],
        questions: [
          { question: 'What is Grupo Global Z iLabs?', options: ["Our platform's technology arm", 'A leisure community', 'A bank'], answer: 0 },
          { question: 'Before publishing something new, we must…', options: ['Publish it untested', 'Test it and communicate the result', 'Hide it from the team'], answer: 1 },
          { question: 'What is never shared by message or email?', options: ['A greeting', 'Main passwords', 'A course title'], answer: 1 },
        ],
      },
      {
        title: 'Absolute transparency and anti-fraud principle',
        description: 'Our principle above all: tell the truth, verify, and keep a record.',
        content: [
          'Grupo Global Plataforma Bilateral acts with absolute transparency and an anti-fraud principle above all. That means saying only what is true and verified, without inventing figures, names or endorsements, and correcting any mistake clearly.',
          'Trust is our greatest asset: every document that goes outside is clean and checked, every fact can be verified and every commitment is recorded on the platform. That is how the intranet, the extranet, Gatsbie and Z iLabs stay on the right track.',
        ],
        practice: [
          'Verify names, dates and facts before sending or publishing.',
          'If something is not confirmed, say so, without embellishing it.',
          'Protect personal data: share it only when necessary and authorised.',
          'Keep a written record of important agreements and sends.',
        ],
        questions: [
          { question: 'What is our principle above all?', options: ['Absolute transparency and anti-fraud principle', 'Promising without verifying', 'Hiding mistakes'], answer: 0 },
          { question: 'If a fact is not confirmed, what do we do?', options: ['Invent it to look good', 'Say so, without embellishing it', 'Publish it anyway'], answer: 1 },
          { question: 'How do documents go outside?', options: ['Clean, checked and verifiable', 'With unchecked internal data', 'With no title or date'], answer: 0 },
        ],
      },
    ],
  },

  ar: {
    labels: { who: 'لمن هذه الدورة', duration: 'المدة التقديرية', requirements: 'المتطلبات', end: 'في النهاية', practice: 'في التطبيق العملي', lesson: 'الدرس' },
    title: 'المعرفة الثنائية في Grupo Global: الإنترانت والإكسترانت على الطريق الصحيح',
    short: 'تعلّم أساس المعرفة الثنائية وكيفية العمل الجيد في إنترانت وإكسترانت Grupo Global، مع قيادة نظام Grupo Global Gatsbie وGrupo Global Z iLabs بشفافية مطلقة ومبدأ مكافحة الاحتيال.',
    long: 'تدرّب هذه الدورة الأشخاص في منصتنا على طريقة عمل مشتركة: تبادل المعرفة في الاتجاهين، والعناية ببيتنا الداخلي (الإنترانت)، وفتح الباب الآمن إلى الخارج (الإكسترانت)، وتقوية مجتمع Grupo Global Gatsbie، والاستفادة من تقنية Grupo Global Z iLabs. كل درس يحمل محتوى واضحًا وأسئلة للتحقق، حتى يتقدم الفريق كله على الطريق الصحيح، بنظام وثقة وشفافية مطلقة.',
    who: 'أعضاء الفريق والمجتمع الذين يستخدمون منصتنا',
    duration: '6 دروس · نحو 60 إلى 90 دقيقة في المجموع',
    requirements: 'لا شيء. فقط الرغبة في التعلم والعمل الجماعي',
    end: 'ستعرف ما هي المعرفة الثنائية، وكيف تستخدم الإنترانت والإكسترانت، وكيف تقود نظام Gatsbie وZ iLabs بشفافية',
    lessons: [
      {
        title: 'الأساس: المعرفة الثنائية',
        description: 'ما معنى تبادل المعرفة في الاتجاهين، ولماذا هو أساس Grupo Global.',
        content: [
          'المعرفة الثنائية جسر ذو اتجاهين: كل شخص يقدّم ما يعرفه ويتلقى ما يعرفه الطرف الآخر. لا أحد مرسِل فقط ولا متلقٍّ فقط. عندما يعلّم طرفٌ سوقَه وثقافتَه وطريقة عمله، ويردّ الطرف الآخر بخبرته وتقنيته وعلاقاته، ينمو الطرفان معًا في الوقت نفسه.',
          'هذا الأساس يدعم نظامنا كله. الإنترانت يحفظ وينظّم ما نتعلمه في الداخل؛ والإكسترانت يشاركه بأمان مع الخارج؛ ومجتمع Grupo Global Gatsbie يربط الناس، وGrupo Global Z iLabs يوفّر التقنية حتى يكون هذا التبادل سريعًا وواضحًا.',
        ],
        practice: [
          'استمع أولًا: افهم ما يحتاجه الطرف الآخر قبل أن تقترح.',
          'شارك بوضوح: مستندات منظمة وعناوين واضحة وتواريخ.',
          'ردّ في الاتجاهين: كل مساهمة تستحق ردًّا ومتابعة.',
          'اترك أثرًا مكتوبًا: ما نتعلمه يُحفظ في المنصة للفريق كله.',
        ],
        questions: [
          { question: 'ما هي المعرفة الثنائية؟', options: ['الاحتفاظ بالمعلومات لنفسك فقط', 'تبادل المعرفة في الاتجاهين، عطاءً وتلقّيًا', 'إرسال رسائل دون انتظار رد'], answer: 1 },
          { question: 'ماذا يفعل كل طرف على الجسر الثنائي؟', options: ['طرف يعلّم والآخر يستمع فقط', 'الطرفان يساهمان والطرفان يتعلمان', 'لا أحد يشارك شيئًا'], answer: 1 },
          { question: 'أين يُحفظ ما نتعلمه للفريق؟', options: ['في المنصة، منظمًا وموثقًا', 'في ذاكرة كل شخص فقط', 'على أوراق مبعثرة بلا تاريخ'], answer: 0 },
        ],
      },
      {
        title: 'الإنترانت: بيتنا الداخلي المنظم',
        description: 'كيفية استخدام الإنترانت حتى يعمل الفريق بنظام ومعرفة وعلى الطريق الصحيح.',
        content: [
          'الإنترانت هو بيتنا الداخلي: المساحة الخاصة حيث يحفظ الفريق المستندات والمهام والتقاويم والإشعارات. البيت المنظم يوفّر الوقت ويمنع الأخطاء: كل مستند في مكانه، بعنوان واضح وتاريخ ومسؤول.',
          'في الإنترانت يعرف كل شخص ما يخصه من عمل، وما تقرر، وأين توجد أحدث نسخة من كل مستند. الأمور الداخلية تبقى في الداخل: بيانات الفريق والمسودات والإدارة اليومية لا تخرج دون إذن.',
        ],
        practice: [
          'ارفع كل مستند إلى مجلده، بعنوان واضح وتاريخ.',
          'استخدم دائمًا أحدث نسخة وأخبر الفريق بالتغييرات.',
          'راجع مهامك وإشعاراتك كل يوم عند البدء.',
          'احمِ حسابك: كلمة مرور آمنة ولا تُشارك أبدًا.',
        ],
        questions: [
          { question: 'ما هو الإنترانت؟', options: ['المساحة الداخلية الخاصة بالفريق', 'صفحة عامة للجميع', 'بريد شخصي'], answer: 0 },
          { question: 'كيف يُحفظ المستند في الإنترانت؟', options: ['بلا عنوان وفي أي مكان', 'في مجلده، بعنوان واضح وتاريخ ومسؤول', 'على حاسوب شخص واحد فقط'], answer: 1 },
          { question: 'ماذا يحدث للمعلومات الداخلية؟', options: ['تُنشر في الخارج دون إشعار', 'تُشارك مع أي شخص', 'تبقى في الداخل ولا تخرج إلا بإذن'], answer: 2 },
        ],
      },
      {
        title: 'الإكسترانت: الباب الآمن إلى الخارج',
        description: 'كيفية المشاركة مع أشخاص في الخارج بطريقة آمنة ومنظمة ومهنية.',
        content: [
          'الإكسترانت هو الباب الآمن لبيتنا: مساحة مضبوطة نشارك فيها مع أشخاص مأذونين في الخارج — شركاء وشركات ومستثمرين — ما يجب أن يروه فقط، لا أكثر ولا أقل.',
          'كل شخص خارجي يدخل بحسابه الخاص ويرى منطقته فقط. وهكذا نقدّم المستندات والدورات والمقترحات بصورة مهنية، ونعرف من تلقّى ماذا ومتى.',
        ],
        practice: [
          'قبل المشاركة، تأكد أن المستند هو النسخة النهائية النظيفة.',
          'امنح الوصول فقط لمن يحتاجه، وإلى منطقته فقط.',
          'لا تشارك أبدًا البيانات الشخصية أو المستندات الداخلية عبر الإكسترانت.',
          'سجّل كل إرسال: ماذا، ولمن، ومتى.',
        ],
        questions: [
          { question: 'ما فائدة الإكسترانت؟', options: ['المشاركة بأمان مع أشخاص مأذونين في الخارج', 'حفظ المسودات الداخلية', 'نشر كل شيء دون ضبط'], answer: 0 },
          { question: 'ماذا يرى كل شخص خارجي؟', options: ['الإنترانت كله', 'منطقته المأذونة فقط', 'البيانات الشخصية للفريق'], answer: 1 },
          { question: 'قبل مشاركة مستند في الخارج، يجب أن...', options: ['نرسله دون مراجعة', 'نتأكد أنه النسخة النهائية النظيفة', 'نزيل عنوانه'], answer: 1 },
        ],
      },
      {
        title: 'Grupo Global Gatsbie: المجتمع الذي يربط الناس',
        description: 'كيفية قيادة نظام Grupo Global Gatsbie وتقوية المجتمع كل يوم.',
        content: [
          'Grupo Global Gatsbie هو مجتمعنا: المكان الذي يلتقي فيه الناس ويتبادلون المعرفة الثنائية وتولد الفرص. المجتمع القوي يُدفع إلى الأمام كل يوم بمحتوى قيّم وترحيب حسن ومتابعة قريبة.',
          'نحن ندفع المجتمع إلى الأمام: كل منشور وكل رد وكل عضو جديد له قيمة. نقدّم الإنترانت والإكسترانت لدينا كميزة مركزية، لأن من ينضم إلى المجتمع يجد النظام والتدريب وفريقًا يردّ ويتابع.',
        ],
        practice: [
          'رحّب بكل شخص جديد وعرّفه بالمجتمع.',
          'انشر محتوى مفيدًا وإيجابيًا بانتظام.',
          'ردّ على الرسائل وتابع كل اهتمام.',
          'ادعُ الناس لاكتشاف المنصة ودوراتها، مثل هذه الدورة.',
        ],
        questions: [
          { question: 'ما هو Grupo Global Gatsbie بالنسبة لنا؟', options: ['مجتمعنا الذي يربط الناس', 'أرشيف مغلق', 'برنامج محاسبة'], answer: 0 },
          { question: 'كيف يقوى المجتمع؟', options: ['بعدم النشر أبدًا', 'بمحتوى قيّم وترحيب حسن ومتابعة', 'بتجاهل الرسائل'], answer: 1 },
          { question: 'ما الميزة المركزية التي نقدّمها في المجتمع؟', options: ['الإنترانت والإكسترانت المنظمان لدينا', 'الفوضى الداخلية', 'لا ميزة على الإطلاق'], answer: 0 },
        ],
      },
      {
        title: 'Grupo Global Z iLabs: التقنية في خدمة الفريق',
        description: 'كيفية قيادة نظام Grupo Global Z iLabs حتى تبقى المنصة على الطريق الصحيح.',
        content: [
          'Grupo Global Z iLabs هو ذراعنا التقني: الفريق الذي يبني المنصة ويعتني بها حتى يعمل الإنترانت والإكسترانت والدورات جيدًا كل يوم. التقنية في خدمة الناس، وليس العكس.',
          'قيادة هذا النظام جيدًا تعني الاختبار قبل النشر، والإبلاغ عن الأعطال بوضوح، وطلب التحسينات بأمثلة ملموسة، واحترام الوصول والأمان الذي يحدده الفريق التقني.',
        ],
        practice: [
          'اختبر كل جديد وأبلغ بما يعمل وما يحتاج إلى تعديل.',
          'صِف الأعطال بلقطات شاشة وخطوات واضحة، بهدوء ودون لوم.',
          'لا تشارك أبدًا كلمات المرور الرئيسية عبر الرسائل أو البريد.',
          'اقترح تحسينات وأنت تفكر في من يستخدم المنصة كل يوم.',
        ],
        questions: [
          { question: 'ما هو Grupo Global Z iLabs؟', options: ['الذراع التقني لمنصتنا', 'مجتمع ترفيهي', 'بنك'], answer: 0 },
          { question: 'قبل نشر أي جديد، يجب أن...', options: ['ننشره دون اختبار', 'نختبره ونبلغ بالنتيجة', 'نخفيه عن الفريق'], answer: 1 },
          { question: 'ما الذي لا يُشارك أبدًا عبر الرسائل أو البريد؟', options: ['تحية', 'كلمات المرور الرئيسية', 'عنوان دورة'], answer: 1 },
        ],
      },
      {
        title: 'الشفافية المطلقة ومبدأ مكافحة الاحتيال',
        description: 'مبدؤنا قبل كل شيء: قول الحقيقة والتحقق والتوثيق.',
        content: [
          'تعمل Grupo Global Plataforma Bilateral بشفافية مطلقة ومبدأ مكافحة الاحتيال قبل كل شيء. وهذا يعني قول ما هو صحيح وموثّق فقط، دون اختراع أرقام أو أسماء أو تأييدات، وتصحيح أي خطأ بوضوح.',
          'الثقة هي أكبر أصولنا: كل مستند يخرج إلى الخارج نظيف ومراجَع، وكل معلومة قابلة للتحقق، وكل التزام مسجل في المنصة. وهكذا يبقى الإنترانت والإكسترانت وGatsbie وZ iLabs على الطريق الصحيح.',
        ],
        practice: [
          'تحقق من الأسماء والتواريخ والمعلومات قبل الإرسال أو النشر.',
          'إذا لم يكن شيء مؤكدًا، قل ذلك دون تجميل.',
          'احمِ البيانات الشخصية: لا تُشارك إلا عند الضرورة وبإذن.',
          'احتفظ بسجل مكتوب للاتفاقات والإرسالات المهمة.',
        ],
        questions: [
          { question: 'ما مبدؤنا قبل كل شيء؟', options: ['الشفافية المطلقة ومبدأ مكافحة الاحتيال', 'الوعد دون تحقق', 'إخفاء الأخطاء'], answer: 0 },
          { question: 'إذا لم تكن معلومة مؤكدة، ماذا نفعل؟', options: ['نخترعها لنبدو جيدين', 'نقول ذلك دون تجميل', 'ننشرها على أي حال'], answer: 1 },
          { question: 'كيف تخرج المستندات إلى الخارج؟', options: ['نظيفة ومراجَعة وقابلة للتحقق', 'ببيانات داخلية غير مراجَعة', 'بلا عنوان ولا تاريخ'], answer: 0 },
        ],
      },
    ],
  },
}

/** One platform course (Courses & Events) for a language. */
function buildCourse(code) {
  const lang = LANGUAGES[code]
  const { labels } = lang
  const description = [
    lang.short,
    lang.long,
    `${labels.who}: ${lang.who}`,
    `${labels.duration}: ${lang.duration}`,
    `${labels.requirements}: ${lang.requirements}`,
    `${labels.end}: ${lang.end}`,
  ].join('\n\n')
  const lessons = lang.lessons.map((lesson, index) => ({
    title: `${labels.lesson} ${index + 1}. ${lesson.title}`,
    body: [
      lesson.description,
      ...lesson.content,
      `${labels.practice}\n${lesson.practice.map((line) => `• ${line}`).join('\n')}`,
    ].join('\n\n'),
  }))
  const quiz = lang.lessons.flatMap((lesson, index) => lesson.questions.map((item) => ({
    question: `${labels.lesson} ${index + 1} · ${item.question}`,
    options: item.options,
    answer: item.answer,
  })))
  return {
    module_type: 'COMPLIANCE_COURSE',
    title: lang.title,
    description,
    // Intranet and Extranet: Ernesto wants it on both, to attract more people (21 Dec 2026).
    access_tier: 'EVERYONE',
    pass_mark: 70,
    lessons,
    quiz,
  }
}

export const BILATERAL_COURSE_LANGUAGES = Object.keys(LANGUAGES)
export const bilateralCourses = BILATERAL_COURSE_LANGUAGES.map((code) => ({ language: code, ...buildCourse(code) }))
export default bilateralCourses
