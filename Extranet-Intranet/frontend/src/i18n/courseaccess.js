// Courses open to everyone (client, 21 Dec 2026): the course audience that reaches the Extranet, and the
// Extranet's course page, which now holds open courses as well as required ones.
// English key -> [es, ar, ru, fr, hi].
const TEXTS = {
  'Everyone (Intranet + Extranet)': [
    'Todos (Intranet + Extranet)',
    'الجميع (الشبكة الداخلية + الشبكة الخارجية)',
    'Все (интранет + экстранет)',
    'Tout le monde (Intranet + Extranet)',
    'सभी (इंट्रानेट + एक्स्ट्रानेट)',
  ],
  'Training & courses': ['Formación y cursos', 'التدريب والدورات', 'Обучение и курсы', 'Formation et cours', 'प्रशिक्षण और कोर्स'],
  'Grupo Global courses for members, and any course you must complete.': [
    'Cursos de Grupo Global para los miembros y cualquier curso que deba completar.',
    'دورات Grupo Global للأعضاء، وأي دورة يجب عليك إكمالها.',
    'Курсы Grupo Global для участников и курсы, которые вам нужно пройти.',
    'Les cours de Grupo Global pour les membres, et tout cours que vous devez suivre.',
    'सदस्यों के लिए Grupo Global के कोर्स, और वे कोर्स जो आपको पूरे करने हैं।',
  ],
}

const pick = (index) => Object.fromEntries(Object.entries(TEXTS).map(([key, values]) => [key, values[index]]))

export const courseAccessEs = pick(0)
export const courseAccessAr = pick(1)
export const courseAccessRu = pick(2)
export const courseAccessFr = pick(3)
export const courseAccessHi = pick(4)
