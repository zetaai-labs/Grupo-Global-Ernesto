// Simple home page and sidebar: "More" groups, "See all" links and plain-word activity.
// English key -> [es, ar, ru, fr].
const TEXTS = {
  More: ['Más', 'المزيد', 'Ещё', 'Plus'],
  'See all': ['Ver todo', 'عرض الكل', 'Показать все', 'Tout voir'],
  'Show less': ['Ver menos', 'عرض أقل', 'Свернуть', 'Voir moins'],
  'Added a user': ['Añadió un usuario', 'أضاف مستخدمًا', 'Добавил пользователя', 'A ajouté un utilisateur'],
  'Added a company': ['Añadió una empresa', 'أضاف شركة', 'Добавил компанию', 'A ajouté une entreprise'],
  'Registered a company': ['Registró una empresa', 'سجّل شركة', 'Зарегистрировал компанию', 'A inscrit une entreprise'],
  'Sent company documents for approval': ['Envió documentos de empresa para aprobación', 'أرسل مستندات الشركة للموافقة', 'Отправил документы компании на одобрение', 'A envoyé des documents d’entreprise pour approbation'],
  'Approved a company': ['Aprobó una empresa', 'وافق على شركة', 'Одобрил компанию', 'A approuvé une entreprise'],
  'Rejected a company': ['Rechazó una empresa', 'رفض شركة', 'Отклонил компанию', 'A refusé une entreprise'],
  'Uploaded a file': ['Subió un archivo', 'رفع ملفًا', 'Загрузил файл', 'A téléversé un fichier'],
  'Created a folder': ['Creó una carpeta', 'أنشأ مجلدًا', 'Создал папку', 'A créé un dossier'],
  'Added a business contact': ['Añadió un contacto comercial', 'أضاف جهة اتصال تجارية', 'Добавил деловой контакт', 'A ajouté un contact commercial'],
  'Created a project': ['Creó un proyecto', 'أنشأ مشروعًا', 'Создал проект', 'A créé un projet'],
  'Sent an approval request': ['Envió una solicitud de aprobación', 'أرسل طلب موافقة', 'Отправил запрос на одобрение', 'A envoyé une demande d’approbation'],
  'Answered an approval request': ['Respondió una solicitud de aprobación', 'ردّ على طلب موافقة', 'Ответил на запрос на одобрение', 'A répondu à une demande d’approbation'],
  'Created a quote': ['Creó un presupuesto', 'أنشأ عرض سعر', 'Создал коммерческое предложение', 'A créé un devis'],
  'Sent a quote': ['Envió un presupuesto', 'أرسل عرض سعر', 'Отправил коммерческое предложение', 'A envoyé un devis'],
  'A quote was accepted': ['Se aceptó un presupuesto', 'تم قبول عرض سعر', 'Предложение принято', 'Un devis a été accepté'],
  'Refunded an invoice': ['Reembolsó una factura', 'استرد فاتورة', 'Оформил возврат по счёту', 'A remboursé une facture'],
  'Made a shop sale': ['Hizo una venta en tienda', 'أجرى عملية بيع في المتجر', 'Провёл продажу в магазине', 'A fait une vente en boutique'],
  'Received a payment': ['Recibió un pago', 'استلم دفعة', 'Получил платёж', 'A reçu un paiement'],
  'Started a membership': ['Inició una membresía', 'بدأ عضوية', 'Оформил членство', 'A commencé une adhésion'],
  'Created a course': ['Creó un curso', 'أنشأ دورة', 'Создал курс', 'A créé un cours'],
  'Passed a course': ['Aprobó un curso', 'اجتاز دورة', 'Прошёл курс', 'A réussi un cours'],
  'Imported business contacts': ['Importó contactos comerciales', 'استورد جهات اتصال تجارية', 'Импортировал деловые контакты', 'A importé des contacts commerciaux'],
  'Imported an investor list': ['Importó una lista de inversores', 'استورد قائمة مستثمرين', 'Импортировал список инвесторов', 'A importé une liste d’investisseurs'],
  'Gave an ethics warning': ['Dio un aviso ético', 'أصدر تحذيرًا أخلاقيًا', 'Вынес этическое предупреждение', 'A donné un avertissement éthique'],
  'Suspended an account for ethics': ['Suspendió una cuenta por ética', 'علّق حسابًا لأسباب أخلاقية', 'Приостановил аккаунт по этике', 'A suspendu un compte pour éthique'],
  // Login page: register call to action
  'New to Grupo Global?': ['¿Nuevo en Grupo Global?', 'جديد في Grupo Global؟', 'Впервые в Grupo Global?', 'Nouveau chez Grupo Global ?'],
  'Register your company': ['Registra tu empresa', 'سجّل شركتك', 'Зарегистрируйте компанию', 'Inscrivez votre entreprise'],
  'Verified business network': ['Red empresarial verificada', 'شبكة أعمال موثّقة', 'Проверенная деловая сеть', 'Réseau d’affaires vérifié'],
  'Partners, deals and investors': ['Socios, negocios e inversores', 'شركاء وصفقات ومستثمرون', 'Партнёры, сделки и инвесторы', 'Partenaires, affaires et investisseurs'],
  'Spain · Europe · India · Global': ['España · Europa · India · Global', 'إسبانيا · أوروبا · الهند · عالمي', 'Испания · Европа · Индия · Весь мир', 'Espagne · Europe · Inde · Monde'],
  'Our compliance team reviews every request and emails your access.': [
    'Nuestro equipo de cumplimiento revisa cada solicitud y te envía el acceso por correo.',
    'يراجع فريق الامتثال كل طلب ويرسل إليك بيانات الدخول بالبريد الإلكتروني.',
    'Наша служба комплаенса проверяет каждую заявку и присылает доступ по почте.',
    'Notre équipe conformité examine chaque demande et vous envoie vos accès par e-mail.',
  ],
}

const pick = (index) => Object.fromEntries(Object.entries(TEXTS).map(([key, values]) => [key, values[index]]))
export const simpleHomeEs = pick(0)
export const simpleHomeAr = pick(1)
export const simpleHomeRu = pick(2)
export const simpleHomeFr = pick(3)
