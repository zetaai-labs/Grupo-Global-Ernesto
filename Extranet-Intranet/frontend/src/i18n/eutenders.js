// EU public tenders (client, 28 Dec 2026): the EU Publications Office widget in the Intranet and Extranet.
// English key -> [es, ar, ru, fr, hi].
const TEXTS = {
  'EU public tenders': ['Licitaciones públicas UE', 'المناقصات العامة للاتحاد الأوروبي', 'Госзакупки ЕС', 'Marchés publics UE', 'ईयू सार्वजनिक निविदाएँ'],
  'EUROPEAN UNION': ['UNIÓN EUROPEA', 'الاتحاد الأوروبي', 'ЕВРОПЕЙСКИЙ СОЮЗ', 'UNION EUROPÉENNE', 'यूरोपीय संघ'],
  'Public procurement opportunities from the EU Publications Office, kept up to date by the European Union.': [
    'Oportunidades de contratación pública de la Oficina de Publicaciones de la UE, actualizadas por la propia Unión Europea.',
    'فرص المشتريات العامة من مكتب منشورات الاتحاد الأوروبي، يحدّثها الاتحاد الأوروبي نفسه.',
    'Возможности госзакупок от Бюро публикаций ЕС, которые обновляет сам Европейский союз.',
    'Opportunités de marchés publics de l’Office des publications de l’UE, tenues à jour par l’Union européenne.',
    'यूरोपीय संघ के प्रकाशन कार्यालय से सार्वजनिक खरीद के अवसर, जिन्हें यूरोपीय संघ स्वयं अपडेट रखता है।',
  ],
  'Open on op.europa.eu': ['Abrir en op.europa.eu', 'فتح على op.europa.eu', 'Открыть на op.europa.eu', 'Ouvrir sur op.europa.eu', 'op.europa.eu पर खोलें'],
  'Loading the tenders from the EU portal…': [
    'Cargando las licitaciones del portal de la UE…',
    'جارٍ تحميل المناقصات من بوابة الاتحاد الأوروبي…',
    'Загрузка закупок с портала ЕС…',
    'Chargement des marchés depuis le portail de l’UE…',
    'ईयू पोर्टल से निविदाएँ लोड हो रही हैं…',
  ],
  'Source: Publications Office of the European Union (op.europa.eu). Grupo Global does not change this information.': [
    'Fuente: Oficina de Publicaciones de la Unión Europea (op.europa.eu). Grupo Global no modifica esta información.',
    'المصدر: مكتب منشورات الاتحاد الأوروبي (op.europa.eu). لا تغيّر Grupo Global هذه المعلومات.',
    'Источник: Бюро публикаций Европейского союза (op.europa.eu). Grupo Global не изменяет эти данные.',
    'Source : Office des publications de l’Union européenne (op.europa.eu). Grupo Global ne modifie pas ces informations.',
    'स्रोत: यूरोपीय संघ का प्रकाशन कार्यालय (op.europa.eu)। Grupo Global इस जानकारी में कोई बदलाव नहीं करता।',
  ],
  'Public procurement opportunities from the European Union.': [
    'Oportunidades de contratación pública de la Unión Europea.',
    'فرص المشتريات العامة من الاتحاد الأوروبي.',
    'Возможности госзакупок Европейского союза.',
    'Opportunités de marchés publics de l’Union européenne.',
    'यूरोपीय संघ से सार्वजनिक खरीद के अवसर।',
  ],
}

const pick = (index) => Object.fromEntries(Object.entries(TEXTS).map(([key, values]) => [key, values[index]]))

export const euTendersEs = pick(0)
export const euTendersAr = pick(1)
export const euTendersRu = pick(2)
export const euTendersFr = pick(3)
export const euTendersHi = pick(4)
