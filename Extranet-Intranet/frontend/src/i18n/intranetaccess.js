// Intranet access requests (a member asks, an administrator approves). English key -> [es, ar, ru, fr, hi].
const TEXTS = {
  'This account does not have Intranet access yet': [
    'Esta cuenta aún no tiene acceso a la Intranet',
    'هذا الحساب لا يملك صلاحية الوصول إلى الإنترانت بعد',
    'У этой учётной записи пока нет доступа к интранету',
    'Ce compte n’a pas encore accès à l’intranet',
    'इस खाते को अभी इंट्रानेट की पहुँच नहीं है',
  ],
  'The Intranet is for Grupo Global staff. {name}, your account is a member account, so it opens the Extranet. If you work for Grupo Global, ask the administrator for access.': [
    'La Intranet es para el personal de Grupo Global. {name}, su cuenta es de miembro, por eso se abre la Extranet. Si trabaja para Grupo Global, pida acceso al administrador.',
    'الإنترانت مخصص لموظفي Grupo Global. {name}، حسابك حساب عضو، لذلك يفتح الإكسترانت. إذا كنت تعمل لدى Grupo Global، فاطلب الوصول من المسؤول.',
    'Интранет предназначен для сотрудников Grupo Global. {name}, ваша учётная запись — учётная запись участника, поэтому открывается экстранет. Если вы работаете в Grupo Global, запросите доступ у администратора.',
    'L’intranet est réservé au personnel de Grupo Global. {name}, votre compte est un compte membre, il ouvre donc l’extranet. Si vous travaillez pour Grupo Global, demandez l’accès à l’administrateur.',
    'इंट्रानेट Grupo Global के कर्मचारियों के लिए है। {name}, आपका खाता सदस्य खाता है, इसलिए एक्स्ट्रानेट खुलता है। यदि आप Grupo Global के लिए काम करते हैं, तो व्यवस्थापक से पहुँच माँगें।',
  ],
  'Your request is waiting for approval': [
    'Su solicitud está pendiente de aprobación',
    'طلبك بانتظار الموافقة',
    'Ваш запрос ожидает одобрения',
    'Votre demande attend une validation',
    'आपका अनुरोध स्वीकृति की प्रतीक्षा में है',
  ],
  'The administrator has been told. You will get a notification when they decide. Meanwhile you can keep using the Extranet.': [
    'El administrador ya ha sido avisado. Recibirá una notificación cuando decida. Mientras tanto puede seguir usando la Extranet.',
    'تم إبلاغ المسؤول. ستصلك إشعار عند اتخاذ القرار. في الأثناء يمكنك متابعة استخدام الإكسترانت.',
    'Администратор уведомлён. Вы получите уведомление, когда он примет решение. А пока можете пользоваться экстранетом.',
    'L’administrateur a été prévenu. Vous recevrez une notification dès sa décision. En attendant, vous pouvez continuer à utiliser l’extranet.',
    'व्यवस्थापक को सूचित कर दिया गया है। निर्णय होने पर आपको सूचना मिलेगी। तब तक आप एक्स्ट्रानेट का उपयोग जारी रख सकते हैं।',
  ],
  'Your last request was declined. You can ask again.': [
    'Su última solicitud fue rechazada. Puede volver a pedirlo.',
    'تم رفض طلبك الأخير. يمكنك الطلب مرة أخرى.',
    'Ваш последний запрос отклонён. Можно запросить снова.',
    'Votre dernière demande a été refusée. Vous pouvez la renouveler.',
    'आपका पिछला अनुरोध अस्वीकार कर दिया गया। आप फिर से अनुरोध कर सकते हैं।',
  ],
  'Message for the administrator (optional)': [
    'Mensaje para el administrador (opcional)',
    'رسالة إلى المسؤول (اختياري)',
    'Сообщение администратору (необязательно)',
    'Message pour l’administrateur (facultatif)',
    'व्यवस्थापक के लिए संदेश (वैकल्पिक)',
  ],
  'For example: I work in the Madrid office.': [
    'Por ejemplo: trabajo en la oficina de Madrid.',
    'مثال: أعمل في مكتب مدريد.',
    'Например: я работаю в мадридском офисе.',
    'Par exemple : je travaille au bureau de Madrid.',
    'उदाहरण: मैं मैड्रिड कार्यालय में काम करता/करती हूँ।',
  ],
  'Request Intranet access': ['Solicitar acceso a la Intranet', 'طلب الوصول إلى الإنترانت', 'Запросить доступ к интранету', 'Demander l’accès à l’intranet', 'इंट्रानेट पहुँच का अनुरोध करें'],
  'Check again': ['Comprobar de nuevo', 'تحقق مرة أخرى', 'Проверить снова', 'Vérifier à nouveau', 'फिर से जाँचें'],
  'Go to the Extranet': ['Ir a la Extranet', 'الذهاب إلى الإكسترانت', 'Перейти в экстранет', 'Aller à l’extranet', 'एक्स्ट्रानेट पर जाएँ'],
  'Sending…': ['Enviando…', 'جارٍ الإرسال…', 'Отправка…', 'Envoi…', 'भेजा जा रहा है…'],
  'Intranet access requests': ['Solicitudes de acceso a la Intranet', 'طلبات الوصول إلى الإنترانت', 'Запросы доступа к интранету', 'Demandes d’accès à l’intranet', 'इंट्रानेट पहुँच अनुरोध'],
  'Members who chose the Intranet. Approve with a staff role, or decline: they stay on the Extranet.': [
    'Miembros que eligieron la Intranet. Apruebe con un rol de personal o rechace: seguirán en la Extranet.',
    'أعضاء اختاروا الإنترانت. وافق مع دور موظف، أو ارفض: سيبقون على الإكسترانت.',
    'Участники, выбравшие интранет. Одобрите с ролью сотрудника или отклоните: они останутся в экстранете.',
    'Membres ayant choisi l’intranet. Approuvez avec un rôle du personnel, ou refusez : ils restent sur l’extranet.',
    'वे सदस्य जिन्होंने इंट्रानेट चुना। कर्मचारी भूमिका के साथ स्वीकृत करें, या अस्वीकार करें: वे एक्स्ट्रानेट पर रहेंगे।',
  ],
  'Asked {date}': ['Solicitado el {date}', 'طُلب في {date}', 'Запрошено {date}', 'Demandé le {date}', '{date} को अनुरोध किया'],
  'Decline the Intranet request from {name}?': [
    '¿Rechazar la solicitud de Intranet de {name}?',
    'رفض طلب الإنترانت من {name}؟',
    'Отклонить запрос доступа к интранету от {name}?',
    'Refuser la demande d’intranet de {name} ?',
    '{name} का इंट्रानेट अनुरोध अस्वीकार करें?',
  ],
  Approve: ['Aprobar', 'موافقة', 'Одобрить', 'Approuver', 'स्वीकृत करें'],
  Decline: ['Rechazar', 'رفض', 'Отклонить', 'Refuser', 'अस्वीकार करें'],
  Approved: ['Aprobada', 'تمت الموافقة', 'Одобрено', 'Approuvée', 'स्वीकृत'],
  Declined: ['Rechazada', 'مرفوض', 'Отклонено', 'Refusée', 'अस्वीकृत'],
  // Server messages and notifications.
  'Intranet access approved': ['Acceso a la Intranet aprobado', 'تمت الموافقة على الوصول إلى الإنترانت', 'Доступ к интранету одобрен', 'Accès à l’intranet approuvé', 'इंट्रानेट पहुँच स्वीकृत'],
  'Intranet access approved.': ['Acceso a la Intranet aprobado.', 'تمت الموافقة على الوصول إلى الإنترانت.', 'Доступ к интранету одобрен.', 'Accès à l’intranet approuvé.', 'इंट्रानेट पहुँच स्वीकृत।'],
  'You can now open the Intranet.': ['Ya puede abrir la Intranet.', 'يمكنك الآن فتح الإنترانت.', 'Теперь вы можете открыть интранет.', 'Vous pouvez maintenant ouvrir l’intranet.', 'अब आप इंट्रानेट खोल सकते हैं।'],
  'Intranet access declined': ['Acceso a la Intranet rechazado', 'تم رفض الوصول إلى الإنترانت', 'В доступе к интранету отказано', 'Accès à l’intranet refusé', 'इंट्रानेट पहुँच अस्वीकृत'],
  'Your account stays on the Extranet. Contact Grupo Global if you think this is a mistake.': [
    'Su cuenta sigue en la Extranet. Contacte con Grupo Global si cree que es un error.',
    'يبقى حسابك على الإكسترانت. تواصل مع Grupo Global إذا كنت تعتقد أن هذا خطأ.',
    'Ваша учётная запись остаётся в экстранете. Свяжитесь с Grupo Global, если считаете это ошибкой.',
    'Votre compte reste sur l’extranet. Contactez Grupo Global si vous pensez qu’il s’agit d’une erreur.',
    'आपका खाता एक्स्ट्रानेट पर ही रहेगा। यदि आपको लगता है कि यह गलती है, तो Grupo Global से संपर्क करें।',
  ],
  'Your request was sent to the administrator.': ['Su solicitud se ha enviado al administrador.', 'تم إرسال طلبك إلى المسؤول.', 'Ваш запрос отправлен администратору.', 'Votre demande a été envoyée à l’administrateur.', 'आपका अनुरोध व्यवस्थापक को भेज दिया गया है।'],
  'Your request is already waiting for the administrator.': ['Su solicitud ya está pendiente del administrador.', 'طلبك بانتظار المسؤول بالفعل.', 'Ваш запрос уже ожидает администратора.', 'Votre demande attend déjà l’administrateur.', 'आपका अनुरोध पहले से व्यवस्थापक की प्रतीक्षा में है।'],
  'Request declined.': ['Solicitud rechazada.', 'تم رفض الطلب.', 'Запрос отклонён.', 'Demande refusée.', 'अनुरोध अस्वीकार किया गया।'],
  'You already have Intranet access.': ['Ya tiene acceso a la Intranet.', 'لديك بالفعل وصول إلى الإنترانت.', 'У вас уже есть доступ к интранету.', 'Vous avez déjà accès à l’intranet.', 'आपके पास पहले से इंट्रानेट पहुँच है।'],
  'Request not found.': ['Solicitud no encontrada.', 'الطلب غير موجود.', 'Запрос не найден.', 'Demande introuvable.', 'अनुरोध नहीं मिला।'],
  'Role is not valid.': ['El rol no es válido.', 'الدور غير صالح.', 'Недопустимая роль.', 'Le rôle n’est pas valide.', 'भूमिका मान्य नहीं है।'],
  'You cannot decide your own request.': ['No puede decidir su propia solicitud.', 'لا يمكنك البت في طلبك الخاص.', 'Нельзя решать по собственному запросу.', 'Vous ne pouvez pas décider de votre propre demande.', 'आप अपने ही अनुरोध पर निर्णय नहीं ले सकते।'],
  'This account is not active.': ['Esta cuenta no está activa.', 'هذا الحساب غير نشط.', 'Эта учётная запись неактивна.', 'Ce compte n’est pas actif.', 'यह खाता सक्रिय नहीं है।'],
  'Could not load your request.': ['No se pudo cargar su solicitud.', 'تعذر تحميل طلبك.', 'Не удалось загрузить ваш запрос.', 'Impossible de charger votre demande.', 'आपका अनुरोध लोड नहीं हो सका।'],
  'Could not send your request.': ['No se pudo enviar su solicitud.', 'تعذر إرسال طلبك.', 'Не удалось отправить запрос.', 'Impossible d’envoyer votre demande.', 'आपका अनुरोध भेजा नहीं जा सका।'],
  'Could not update this request.': ['No se pudo actualizar esta solicitud.', 'تعذر تحديث هذا الطلب.', 'Не удалось обновить запрос.', 'Impossible de mettre à jour cette demande.', 'यह अनुरोध अपडेट नहीं हो सका।'],
}

const pick = (index) => Object.fromEntries(Object.entries(TEXTS).map(([key, values]) => [key, values[index]]))
export const intranetAccessEs = pick(0)
export const intranetAccessAr = pick(1)
export const intranetAccessRu = pick(2)
export const intranetAccessFr = pick(3)
export const intranetAccessHi = pick(4)
