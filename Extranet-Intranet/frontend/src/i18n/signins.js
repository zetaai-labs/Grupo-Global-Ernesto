// Recent sign-ins on the Super Admin's home page (client, 22 Dec 2026): who signed in, with their role, and from where.
// English key -> [es, ar, ru, fr, hi].
const TEXTS = {
  'Recent sign-ins': ['Últimos accesos', 'آخر عمليات تسجيل الدخول', 'Последние входы', 'Dernières connexions', 'हाल के साइन-इन'],
  'Open the login map': ['Abrir el mapa de accesos', 'فتح خريطة تسجيل الدخول', 'Открыть карту входов', 'Ouvrir la carte des connexions', 'लॉगिन मैप खोलें'],
  'Location unknown': ['Ubicación desconocida', 'الموقع غير معروف', 'Местоположение неизвестно', 'Lieu inconnu', 'स्थान अज्ञात'],
  'No sign-ins yet.': ['Todavía no hay accesos.', 'لا توجد عمليات تسجيل دخول بعد.', 'Входов пока нет.', 'Aucune connexion pour le moment.', 'अभी तक कोई साइन-इन नहीं।'],
  'Unusual sign-ins in the last 7 days': [
    'Accesos inusuales en los últimos 7 días',
    'عمليات تسجيل دخول غير معتادة في آخر 7 أيام',
    'Необычные входы за последние 7 дней',
    'Connexions inhabituelles ces 7 derniers jours',
    'पिछले 7 दिनों में असामान्य साइन-इन',
  ],
  'Sign-in': ['Acceso', 'تسجيل دخول', 'Вход', 'Connexion', 'साइन-इन'],
  'Proxy': ['Proxy', 'وكيل (Proxy)', 'Прокси', 'Proxy', 'प्रॉक्सी'],
}

// Role names in Hindi (the other languages have them in usermgmt.js).
const ROLES_HI = {
  'Super Administrator': 'सुपर एडमिनिस्ट्रेटर',
  'Technical Administrator': 'तकनीकी एडमिनिस्ट्रेटर',
  'HR Manager': 'एचआर मैनेजर',
  'Finance Manager': 'फाइनेंस मैनेजर',
  'Manager / Delegate': 'मैनेजर / प्रतिनिधि',
  'Employee / Delegate': 'कर्मचारी / प्रतिनिधि',
  'Partner company': 'पार्टनर कंपनी',
  'Client company': 'क्लाइंट कंपनी',
  'Supplier / Vendor': 'आपूर्तिकर्ता / विक्रेता',
  'Confidential Investor': 'गोपनीय निवेशक',
}

const pick = (index) => Object.fromEntries(Object.entries(TEXTS).map(([key, values]) => [key, values[index]]))

export const signInsEs = pick(0)
export const signInsAr = pick(1)
export const signInsRu = pick(2)
export const signInsFr = pick(3)
export const signInsHi = { ...ROLES_HI, ...pick(4) }
