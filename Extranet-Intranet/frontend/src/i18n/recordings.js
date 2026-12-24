// Meeting recordings (client, 22 Dec 2026): record a video meeting; all staff in India and Spain can watch it.
// English key -> [es, ar, ru, fr, hi].
const TEXTS = {
  'Meeting recordings': ['Grabaciones de reuniones', 'تسجيلات الاجتماعات', 'Записи встреч', 'Enregistrements des réunions', 'मीटिंग रिकॉर्डिंग'],
  'Recorded video meetings, open to all staff in India and Spain.': [
    'Videorreuniones grabadas, abiertas a todo el personal de India y España.',
    'اجتماعات الفيديو المسجلة، متاحة لجميع الموظفين في الهند وإسبانيا.',
    'Записанные видеовстречи, доступные всем сотрудникам в Индии и Испании.',
    'Réunions vidéo enregistrées, ouvertes à tout le personnel en Inde et en Espagne.',
    'रिकॉर्ड की गई वीडियो मीटिंग, भारत और स्पेन के सभी कर्मचारियों के लिए खुली।',
  ],
  'Record meeting': ['Grabar la reunión', 'تسجيل الاجتماع', 'Записать встречу', 'Enregistrer la réunion', 'मीटिंग रिकॉर्ड करें'],
  'Stop recording': ['Detener la grabación', 'إيقاف التسجيل', 'Остановить запись', 'Arrêter l’enregistrement', 'रिकॉर्डिंग रोकें'],
  'Recording': ['Grabando', 'جارٍ التسجيل', 'Идёт запись', 'Enregistrement', 'रिकॉर्डिंग हो रही है'],
  'Start recording? Everyone in the meeting will see that it is being recorded, and all staff can watch it in Meeting recordings.': [
    '¿Empezar a grabar? Todos los participantes verán que se está grabando, y todo el personal podrá verla en Grabaciones de reuniones.',
    'هل تريد بدء التسجيل؟ سيرى جميع المشاركين أن الاجتماع يُسجَّل، ويمكن لجميع الموظفين مشاهدته في تسجيلات الاجتماعات.',
    'Начать запись? Все участники увидят, что идёт запись, а все сотрудники смогут посмотреть её в разделе «Записи встреч».',
    'Commencer l’enregistrement ? Tous les participants verront que la réunion est enregistrée, et tout le personnel pourra la regarder dans Enregistrements des réunions.',
    'रिकॉर्डिंग शुरू करें? मीटिंग में सभी देखेंगे कि रिकॉर्डिंग हो रही है, और सभी कर्मचारी इसे मीटिंग रिकॉर्डिंग में देख सकेंगे।',
  ],
  'This browser cannot record meetings. Use Chrome, Edge or Firefox on a computer.': [
    'Este navegador no puede grabar reuniones. Use Chrome, Edge o Firefox en un ordenador.',
    'لا يمكن لهذا المتصفح تسجيل الاجتماعات. استخدم Chrome أو Edge أو Firefox على جهاز كمبيوتر.',
    'Этот браузер не может записывать встречи. Используйте Chrome, Edge или Firefox на компьютере.',
    'Ce navigateur ne peut pas enregistrer les réunions. Utilisez Chrome, Edge ou Firefox sur un ordinateur.',
    'यह ब्राउज़र मीटिंग रिकॉर्ड नहीं कर सकता। कंप्यूटर पर Chrome, Edge या Firefox का उपयोग करें।',
  ],
  'Saving the recording… {percent}%': ['Guardando la grabación… {percent}%', 'جارٍ حفظ التسجيل… {percent}%', 'Сохранение записи… {percent}%', 'Enregistrement de la vidéo… {percent}%', 'रिकॉर्डिंग सहेजी जा रही है… {percent}%'],
  'Recording saved to Meeting recordings.': ['Grabación guardada en Grabaciones de reuniones.', 'تم حفظ التسجيل في تسجيلات الاجتماعات.', 'Запись сохранена в разделе «Записи встреч».', 'Vidéo enregistrée dans Enregistrements des réunions.', 'रिकॉर्डिंग मीटिंग रिकॉर्डिंग में सहेजी गई।'],
  'Could not save the recording.': ['No se pudo guardar la grabación.', 'تعذّر حفظ التسجيل.', 'Не удалось сохранить запись.', 'Impossible d’enregistrer la vidéo.', 'रिकॉर्डिंग सहेजी नहीं जा सकी।'],
  'Start a meeting': ['Iniciar una reunión', 'بدء اجتماع', 'Начать встречу', 'Démarrer une réunion', 'मीटिंग शुरू करें'],
  'Recordings': ['Grabaciones', 'التسجيلات', 'Записи', 'Enregistrements', 'रिकॉर्डिंग'],
  'Saved meetings': ['Reuniones guardadas', 'اجتماعات محفوظة', 'Сохранённые встречи', 'Réunions enregistrées', 'सहेजी गई मीटिंग'],
  'Total time': ['Tiempo total', 'المدة الإجمالية', 'Общее время', 'Durée totale', 'कुल समय'],
  'Hours:minutes:seconds': ['Horas:minutos:segundos', 'ساعات:دقائق:ثوانٍ', 'Часы:минуты:секунды', 'Heures:minutes:secondes', 'घंटे:मिनट:सेकंड'],
  'Search by meeting, person or room': ['Buscar por reunión, persona o sala', 'ابحث حسب الاجتماع أو الشخص أو الغرفة', 'Поиск по встрече, человеку или комнате', 'Rechercher par réunion, personne ou salle', 'मीटिंग, व्यक्ति या रूम से खोजें'],
  'No recording matches your search.': ['Ninguna grabación coincide con la búsqueda.', 'لا يوجد تسجيل يطابق بحثك.', 'Нет записей по вашему запросу.', 'Aucun enregistrement ne correspond à votre recherche.', 'आपकी खोज से कोई रिकॉर्डिंग मेल नहीं खाती।'],
  'No meetings have been recorded yet. Press Record during a video meeting to save one here.': [
    'Todavía no se ha grabado ninguna reunión. Pulse Grabar durante una videorreunión para guardarla aquí.',
    'لم يتم تسجيل أي اجتماع بعد. اضغط على تسجيل أثناء اجتماع فيديو لحفظه هنا.',
    'Встречи ещё не записывались. Нажмите «Записать» во время видеовстречи, чтобы сохранить её здесь.',
    'Aucune réunion n’a encore été enregistrée. Appuyez sur Enregistrer pendant une réunion vidéo pour l’ajouter ici.',
    'अभी तक कोई मीटिंग रिकॉर्ड नहीं हुई। वीडियो मीटिंग के दौरान रिकॉर्ड दबाएँ, वह यहाँ सहेजी जाएगी।',
  ],
  'Recorded by {name}': ['Grabada por {name}', 'سجّلها {name}', 'Записал(а) {name}', 'Enregistrée par {name}', '{name} द्वारा रिकॉर्ड की गई'],
  'In the meeting': ['En la reunión', 'في الاجتماع', 'Участники', 'Participants', 'मीटिंग में'],
  'Watch': ['Ver', 'مشاهدة', 'Смотреть', 'Regarder', 'देखें'],
  'Delete the recording "{title}"? This cannot be undone.': [
    '¿Eliminar la grabación «{title}»? No se puede deshacer.',
    'هل تريد حذف التسجيل "{title}"؟ لا يمكن التراجع عن ذلك.',
    'Удалить запись «{title}»? Это нельзя отменить.',
    'Supprimer l’enregistrement « {title} » ? Cette action est irréversible.',
    'रिकॉर्डिंग "{title}" हटाएँ? इसे वापस नहीं किया जा सकता।',
  ],
  'Recording deleted.': ['Grabación eliminada.', 'تم حذف التسجيل.', 'Запись удалена.', 'Enregistrement supprimé.', 'रिकॉर्डिंग हटाई गई।'],
  'Could not load the recordings.': ['No se pudieron cargar las grabaciones.', 'تعذّر تحميل التسجيلات.', 'Не удалось загрузить записи.', 'Impossible de charger les enregistrements.', 'रिकॉर्डिंग लोड नहीं हो सकीं।'],
  'Could not open the recording.': ['No se pudo abrir la grabación.', 'تعذّر فتح التسجيل.', 'Не удалось открыть запись.', 'Impossible d’ouvrir l’enregistrement.', 'रिकॉर्डिंग खुल नहीं सकी।'],
  'Could not delete the recording.': ['No se pudo eliminar la grabación.', 'تعذّر حذف التسجيل.', 'Не удалось удалить запись.', 'Impossible de supprimer l’enregistrement.', 'रिकॉर्डिंग हटाई नहीं जा सकी।'],
  'This link has expired. Open the recording again.': ['Este enlace ha caducado. Abra de nuevo la grabación.', 'انتهت صلاحية هذا الرابط. افتح التسجيل مرة أخرى.', 'Срок действия ссылки истёк. Откройте запись снова.', 'Ce lien a expiré. Ouvrez à nouveau l’enregistrement.', 'यह लिंक समाप्त हो गया है। रिकॉर्डिंग फिर से खोलें।'],
  'Only the Super Administrator can delete a recording.': ['Solo el Superadministrador puede eliminar una grabación.', 'يمكن للمسؤول الأعلى فقط حذف تسجيل.', 'Удалять записи может только суперадминистратор.', 'Seul le Super administrateur peut supprimer un enregistrement.', 'केवल सुपर एडमिनिस्ट्रेटर रिकॉर्डिंग हटा सकते हैं।'],
  'The recording is larger than 1 GB.': ['La grabación supera 1 GB.', 'حجم التسجيل أكبر من 1 غيغابايت.', 'Запись больше 1 ГБ.', 'L’enregistrement dépasse 1 Go.', 'रिकॉर्डिंग 1 GB से बड़ी है।'],
}

const pick = (index) => Object.fromEntries(Object.entries(TEXTS).map(([key, values]) => [key, values[index]]))

export const recordingsEs = pick(0)
export const recordingsAr = pick(1)
export const recordingsRu = pick(2)
export const recordingsFr = pick(3)
export const recordingsHi = pick(4)
