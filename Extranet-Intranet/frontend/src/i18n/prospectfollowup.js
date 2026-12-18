// Investor follow-up in the Investor Vault: priority, next step, follow-up date, meeting and opted out.
// English key -> [es, ar, ru, fr, hi].
const TEXTS = {
  'Meeting': ['Reunión', 'اجتماع', 'Встреча', 'Réunion', 'बैठक'],
  'Opted out (do not contact)': ['Oposición (no contactar)', 'اعترض (لا تتواصل)', 'Отказ (не связываться)', 'Opposition (ne pas contacter)', 'मना किया (संपर्क न करें)'],
  'Opted out': ['Oposición', 'اعترض', 'Отказ', 'Opposition', 'मना किया'],
  'P1 · First wave': ['P1 · Primera oleada', 'P1 · الموجة الأولى', 'P1 · Первая волна', 'P1 · Première vague', 'P1 · पहली लहर'],
  'P2 · Second wave': ['P2 · Segunda oleada', 'P2 · الموجة الثانية', 'P2 · Вторая волна', 'P2 · Deuxième vague', 'P2 · दूसरी लहर'],
  'P3 · Reserve': ['P3 · Reserva', 'P3 · احتياطي', 'P3 · Резерв', 'P3 · Réserve', 'P3 · रिज़र्व'],
  'Follow-up due': ['Seguimiento pendiente', 'متابعة مستحقة', 'Пора напомнить', 'Relance à faire', 'फ़ॉलो-अप बाकी'],
  'Priority first': ['Prioridad primero', 'الأولوية أولًا', 'Сначала приоритет', 'Priorité d’abord', 'पहले प्राथमिकता'],
  'Next follow-up first': ['Próximo seguimiento primero', 'أقرب متابعة أولًا', 'Сначала ближайшее напоминание', 'Prochaine relance d’abord', 'सबसे नज़दीकी फ़ॉलो-अप पहले'],
  'Follow-up': ['Seguimiento', 'المتابعة', 'Сопровождение', 'Suivi', 'फ़ॉलो-अप'],
  'Priority': ['Prioridad', 'الأولوية', 'Приоритет', 'Priorité', 'प्राथमिकता'],
  'No priority': ['Sin prioridad', 'بلا أولوية', 'Без приоритета', 'Sans priorité', 'कोई प्राथमिकता नहीं'],
  'Follow-up date': ['Fecha de seguimiento', 'تاريخ المتابعة', 'Дата напоминания', 'Date de relance', 'फ़ॉलो-अप की तारीख'],
  'Next step': ['Próximo paso', 'الخطوة التالية', 'Следующий шаг', 'Prochaine étape', 'अगला कदम'],
  'e.g. Verify the partner on the official website, then send the first message': [
    'p. ej. Verificar al socio en la web oficial y enviar el primer mensaje',
    'مثلًا: التحقق من الشريك على الموقع الرسمي ثم إرسال الرسالة الأولى',
    'напр. Проверить партнёра на официальном сайте, затем отправить первое сообщение',
    'ex. Vérifier l’associé sur le site officiel, puis envoyer le premier message',
    'जैसे: आधिकारिक वेबसाइट पर पार्टनर की पुष्टि करें, फिर पहला संदेश भेजें',
  ],
  'Follow-up due since {date}': ['Seguimiento pendiente desde el {date}', 'المتابعة مستحقة منذ {date}', 'Напоминание просрочено с {date}', 'Relance à faire depuis le {date}', '{date} से फ़ॉलो-अप बाकी'],
  'Save follow-up': ['Guardar seguimiento', 'حفظ المتابعة', 'Сохранить', 'Enregistrer le suivi', 'फ़ॉलो-अप सहेजें'],
  'Mark this fund as opted out? It asked not to be contacted again: its follow-up date is removed and nobody should write to it.': [
    '¿Marcar este fondo como oposición? Ha pedido que no se le contacte más: se borra su fecha de seguimiento y nadie debe escribirle.',
    'هل تريد تمييز هذا الصندوق كمعترض؟ طلب عدم التواصل معه مجددًا: ستُحذف تاريخ متابعته ولا يجوز لأحد مراسلته.',
    'Отметить отказ этого фонда? Он попросил больше не связываться: дата напоминания удаляется, писать ему нельзя.',
    'Marquer ce fonds en opposition ? Il a demandé à ne plus être contacté : sa date de relance est supprimée et personne ne doit lui écrire.',
    'क्या इस फ़ंड को "मना किया" चिह्नित करें? इसने दोबारा संपर्क न करने को कहा है: इसकी फ़ॉलो-अप तारीख हटा दी जाएगी और कोई इसे नहीं लिखेगा।',
  ],
  'This fund asked not to be contacted. Why is it being reopened?': [
    'Este fondo pidió que no se le contactara. ¿Por qué se reabre?',
    'طلب هذا الصندوق عدم التواصل معه. لماذا تتم إعادة فتحه؟',
    'Этот фонд просил не связываться с ним. Почему его снова открывают?',
    'Ce fonds a demandé à ne pas être contacté. Pourquoi le rouvrir ?',
    'इस फ़ंड ने संपर्क न करने को कहा था। इसे दोबारा क्यों खोला जा रहा है?',
  ],
  'This fund asked not to be contacted again. Do not write to it.': [
    'Este fondo pidió que no se le contacte más. No le escriba.',
    'طلب هذا الصندوق عدم التواصل معه مجددًا. لا تراسله.',
    'Этот фонд попросил больше не связываться с ним. Не пишите ему.',
    'Ce fonds a demandé à ne plus être contacté. Ne lui écrivez pas.',
    'इस फ़ंड ने दोबारा संपर्क न करने को कहा है। इसे न लिखें।',
  ],
  'This fund asked not to be contacted, so it cannot get an investor record.': [
    'Este fondo pidió que no se le contacte, así que no puede tener ficha de inversor.',
    'طلب هذا الصندوق عدم التواصل معه، لذلك لا يمكن إنشاء سجل مستثمر له.',
    'Этот фонд просил не связываться с ним, поэтому карточку инвестора создать нельзя.',
    'Ce fonds a demandé à ne pas être contacté : il ne peut pas avoir de fiche investisseur.',
    'इस फ़ंड ने संपर्क न करने को कहा है, इसलिए इसका निवेशक रिकॉर्ड नहीं बन सकता।',
  ],
  'Follow-up saved.': ['Seguimiento guardado.', 'تم حفظ المتابعة.', 'Сохранено.', 'Suivi enregistré.', 'फ़ॉलो-अप सहेजा गया।'],
  'Choose a valid priority.': ['Elija una prioridad válida.', 'اختر أولوية صالحة.', 'Выберите правильный приоритет.', 'Choisissez une priorité valide.', 'सही प्राथमिकता चुनें।'],
  'Choose a valid follow-up date.': ['Elija una fecha de seguimiento válida.', 'اختر تاريخ متابعة صالحًا.', 'Выберите правильную дату.', 'Choisissez une date de relance valide.', 'फ़ॉलो-अप की सही तारीख चुनें।'],
  'Keep the next step under 500 characters.': ['El próximo paso debe tener menos de 500 caracteres.', 'يجب ألا تتجاوز الخطوة التالية 500 حرف.', 'Следующий шаг — не длиннее 500 символов.', 'La prochaine étape doit faire moins de 500 caractères.', 'अगला कदम 500 अक्षरों से कम रखें।'],
  'This fund asked not to be contacted. Write why it is being reopened.': [
    'Este fondo pidió que no se le contactara. Escriba por qué se reabre.',
    'طلب هذا الصندوق عدم التواصل معه. اكتب سبب إعادة فتحه.',
    'Этот фонд просил не связываться с ним. Напишите, почему его снова открывают.',
    'Ce fonds a demandé à ne pas être contacté. Indiquez pourquoi il est rouvert.',
    'इस फ़ंड ने संपर्क न करने को कहा था। लिखें कि इसे दोबारा क्यों खोला जा रहा है।',
  ],
  'This fund asked not to be contacted, so it cannot have a follow-up date.': [
    'Este fondo pidió que no se le contacte, así que no puede tener fecha de seguimiento.',
    'طلب هذا الصندوق عدم التواصل معه، لذلك لا يمكن تحديد تاريخ متابعة له.',
    'Этот фонд просил не связываться с ним, поэтому дату напоминания поставить нельзя.',
    'Ce fonds a demandé à ne pas être contacté : il ne peut pas avoir de date de relance.',
    'इस फ़ंड ने संपर्क न करने को कहा है, इसलिए इसकी फ़ॉलो-अप तारीख नहीं हो सकती।',
  ],
  'Opted out: asked not to be contacted again.': [
    'Oposición: pidió que no se le contacte más.',
    'اعترض: طلب عدم التواصل معه مجددًا.',
    'Отказ: попросил больше не связываться.',
    'Opposition : a demandé à ne plus être contacté.',
    'मना किया: दोबारा संपर्क न करने को कहा।',
  ],
  'This fund asked not to be contacted.': ['Este fondo pidió que no se le contacte.', 'طلب هذا الصندوق عدم التواصل معه.', 'Этот фонд просил не связываться с ним.', 'Ce fonds a demandé à ne pas être contacté.', 'इस फ़ंड ने संपर्क न करने को कहा है।'],
}

const pick = (index) => Object.fromEntries(Object.entries(TEXTS).map(([key, values]) => [key, values[index]]))
export const prospectFollowUpEs = pick(0)
export const prospectFollowUpAr = pick(1)
export const prospectFollowUpRu = pick(2)
export const prospectFollowUpFr = pick(3)
export const prospectFollowUpHi = pick(4)
