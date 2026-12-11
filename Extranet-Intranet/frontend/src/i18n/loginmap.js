// Login map (Administration). English key -> [es, ar, ru, fr].
const TEXTS = {
  'Login map': ['Mapa de accesos', 'خريطة تسجيلات الدخول', 'Карта входов', 'Carte des connexions'],
  'Where people sign in from, with VPN and proxy alerts.': ['Desde dónde inician sesión las personas, con avisos de VPN y proxy.', 'من أين يسجّل الأشخاص الدخول، مع تنبيهات VPN والبروكسي.', 'Откуда входят пользователи, с предупреждениями о VPN и прокси.', 'D’où les personnes se connectent, avec alertes VPN et proxy.'],
  'Where people sign in from. Locations are approximate (from the IP address), and VPN detection is never 100% certain: a red mark means "have a look", not "fraud".': [
    'Desde dónde inician sesión las personas. Las ubicaciones son aproximadas (según la dirección IP) y la detección de VPN nunca es 100 % segura: una marca roja significa «revísalo», no «fraude».',
    'من أين يسجّل الأشخاص الدخول. المواقع تقريبية (من عنوان IP)، واكتشاف VPN ليس مؤكدًا بنسبة 100%: العلامة الحمراء تعني «تحقّق»، وليس «احتيال».',
    'Откуда входят пользователи. Местоположение приблизительное (по IP-адресу), а обнаружение VPN никогда не бывает точным на 100%: красная метка означает «проверьте», а не «мошенничество».',
    'D’où les personnes se connectent. Les lieux sont approximatifs (d’après l’adresse IP) et la détection VPN n’est jamais sûre à 100 % : une marque rouge signifie « à vérifier », pas « fraude ».',
  ],
  Period: ['Periodo', 'الفترة', 'Период', 'Période'],
  'Last {n} days': ['Últimos {n} días', 'آخر {n} يومًا', 'Последние {n} дн.', '{n} derniers jours'],
  'Only unusual sign-ins': ['Solo accesos inusuales', 'تسجيلات الدخول غير المعتادة فقط', 'Только необычные входы', 'Connexions inhabituelles uniquement'],
  'Location lookup is off, so only IP addresses are recorded. Add an ipinfo.io token (IPINFO_TOKEN) to see places on the map and VPN / proxy flags.': [
    'La búsqueda de ubicación está desactivada: solo se guardan las direcciones IP. Añade un token de ipinfo.io (IPINFO_TOKEN) para ver los lugares en el mapa y los avisos de VPN / proxy.',
    'البحث عن الموقع متوقف، لذا تُسجَّل عناوين IP فقط. أضف رمز ipinfo.io (IPINFO_TOKEN) لرؤية الأماكن على الخريطة وتنبيهات VPN / البروكسي.',
    'Определение местоположения выключено, поэтому сохраняются только IP-адреса. Добавьте токен ipinfo.io (IPINFO_TOKEN), чтобы видеть места на карте и отметки VPN / прокси.',
    'La localisation est désactivée : seules les adresses IP sont enregistrées. Ajoutez un jeton ipinfo.io (IPINFO_TOKEN) pour voir les lieux sur la carte et les alertes VPN / proxy.',
  ],
  'The sign-ins could not be loaded.': ['No se han podido cargar los accesos.', 'تعذّر تحميل تسجيلات الدخول.', 'Не удалось загрузить входы.', 'Les connexions n’ont pas pu être chargées.'],
  'Sign-ins': ['Accesos', 'تسجيلات الدخول', 'Входы', 'Connexions'],
  'In the selected period': ['En el periodo elegido', 'في الفترة المحددة', 'За выбранный период', 'Sur la période choisie'],
  Countries: ['Países', 'الدول', 'Страны', 'Pays'],
  'Different countries': ['Países distintos', 'دول مختلفة', 'Разных стран', 'Pays différents'],
  'Unusual sign-ins': ['Accesos inusuales', 'تسجيلات دخول غير معتادة', 'Необычные входы', 'Connexions inhabituelles'],
  'VPN, proxy, Tor, data centre or new country': ['VPN, proxy, Tor, centro de datos o país nuevo', 'VPN أو بروكسي أو Tor أو مركز بيانات أو دولة جديدة', 'VPN, прокси, Tor, дата-центр или новая страна', 'VPN, proxy, Tor, centre de données ou nouveau pays'],
  'Hidden location': ['Ubicación oculta', 'موقع مخفي', 'Скрытое местоположение', 'Lieu masqué'],
  'Through a VPN, proxy or Tor': ['A través de VPN, proxy o Tor', 'عبر VPN أو بروكسي أو Tor', 'Через VPN, прокси или Tor', 'Via un VPN, un proxy ou Tor'],
  'No sign-ins in this period.': ['No hay accesos en este periodo.', 'لا توجد تسجيلات دخول في هذه الفترة.', 'За этот период входов нет.', 'Aucune connexion sur cette période.'],
  When: ['Cuándo', 'متى', 'Когда', 'Quand'],
  Person: ['Persona', 'الشخص', 'Человек', 'Personne'],
  Place: ['Lugar', 'المكان', 'Место', 'Lieu'],
  Connection: ['Conexión', 'الاتصال', 'Подключение', 'Connexion'],
  Alerts: ['Avisos', 'التنبيهات', 'Предупреждения', 'Alertes'],
  Unknown: ['Desconocido', 'غير معروف', 'Неизвестно', 'Inconnu'],
  OK: ['OK', 'سليم', 'OK', 'OK'],
  'and {count} more': ['y {count} más', 'و{count} أخرى', 'и ещё {count}', 'et {count} de plus'],
  'Data centre': ['Centro de datos', 'مركز بيانات', 'Дата-центр', 'Centre de données'],
  'New country': ['País nuevo', 'دولة جديدة', 'Новая страна', 'Nouveau pays'],
  Proxy: ['Proxy', 'بروكسي', 'Прокси', 'Proxy'],
  'Authenticator app': ['App de autenticación', 'تطبيق المصادقة', 'Приложение-аутентификатор', 'Application d’authentification'],
  'Security key': ['Llave de seguridad', 'مفتاح الأمان', 'Ключ безопасности', 'Clé de sécurité'],
  'Single sign-on': ['Inicio de sesión único', 'تسجيل الدخول الموحّد', 'Единый вход', 'Authentification unique'],
  'Unusual sign-in': ['Acceso inusual', 'تسجيل دخول غير معتاد', 'Необычный вход', 'Connexion inhabituelle'],
}

const pick = (index) => Object.fromEntries(Object.entries(TEXTS).map(([key, values]) => [key, values[index]]))
export const loginMapEs = pick(0)
export const loginMapAr = pick(1)
export const loginMapRu = pick(2)
export const loginMapFr = pick(3)
