// Names of the audit log actions, loaded only with the Audit Log page. English is made from the code itself.
// One line per action: CODE|es|ar|ru|fr|hi. A new action without a line here still shows, in English.
const ROWS = `
ACCOUNT_LINK_EMAILED|Enlace de cuenta enviado por correo|إرسال رابط الحساب بالبريد|Ссылка на аккаунт отправлена по почте|Lien du compte envoyé par e-mail|खाते का लिंक ईमेल किया गया
ACCOUNT_LINK_SHOWN_TO_ADMIN|Enlace de cuenta mostrado al administrador|عرض رابط الحساب للمسؤول|Ссылка на аккаунт показана администратору|Lien du compte affiché à l’administrateur|खाते का लिंक व्यवस्थापक को दिखाया गया
ADMIN_BOOTSTRAPPED|Primer administrador creado|إنشاء أول مسؤول|Создан первый администратор|Premier administrateur créé|पहला व्यवस्थापक बनाया गया
AI_REQUEST|Consulta a la IA|طلب إلى الذكاء الاصطناعي|Запрос к ИИ|Demande à l’IA|AI से अनुरोध
ANNOUNCEMENT_CREATED|Anuncio publicado|نشر إعلان|Объявление опубликовано|Annonce publiée|घोषणा प्रकाशित
ASSISTANT_CONTACT_REQUEST|Solicitud de contacto al asistente|طلب تواصل عبر المساعد|Запрос на связь через ассистента|Demande de contact via l’assistant|सहायक से संपर्क अनुरोध
ASSISTANT_KNOWLEDGE_ADDED|Respuesta del asistente añadida|إضافة إجابة للمساعد|Добавлен ответ ассистента|Réponse de l’assistant ajoutée|सहायक का उत्तर जोड़ा गया
ASSISTANT_KNOWLEDGE_DELETED|Respuesta del asistente eliminada|حذف إجابة من المساعد|Удалён ответ ассистента|Réponse de l’assistant supprimée|सहायक का उत्तर हटाया गया
ASSISTANT_KNOWLEDGE_UPDATED|Respuesta del asistente actualizada|تحديث إجابة المساعد|Обновлён ответ ассистента|Réponse de l’assistant modifiée|सहायक का उत्तर अपडेट किया गया
ATTENDANCE_CORRECTED|Fichaje corregido|تصحيح سجل الحضور|Учёт времени исправлен|Pointage corrigé|उपस्थिति सुधारी गई
ATTENDANCE_EXPORT|Fichajes exportados|تصدير سجل الحضور|Учёт времени экспортирован|Pointages exportés|उपस्थिति निर्यात की गई
AUDIT_ANCHOR_FAILED|Error al copiar el registro de auditoría|فشل نسخ سجل التدقيق|Не удалось скопировать журнал аудита|Échec de la copie du journal d’audit|ऑडिट लॉग की प्रति विफल
AUDIT_CHAIN_ANCHORED|Registro de auditoría copiado|نسخ سجل التدقيق|Журнал аудита скопирован|Journal d’audit copié|ऑडिट लॉग की प्रति बनाई गई
AUDIT_CHAIN_BROKEN|Registro de auditoría alterado|اختلال في سجل التدقيق|Нарушена целостность журнала аудита|Journal d’audit altéré|ऑडिट लॉग में छेड़छाड़ मिली
AUDIT_CHAIN_VERIFIED|Integridad de la auditoría verificada|التحقق من سلامة سجل التدقيق|Целостность журнала проверена|Intégrité du journal vérifiée|ऑडिट लॉग की अखंडता जाँची गई
AUDIT_EXPORTED|Registro de auditoría exportado|تصدير سجل التدقيق|Журнал аудита экспортирован|Journal d’audit exporté|ऑडिट लॉग निर्यात किया गया
BACKUP_CREATED|Copia de seguridad creada|إنشاء نسخة احتياطية|Создана резервная копия|Sauvegarde créée|बैकअप बनाया गया
BACKUP_RESTORED|Copia de seguridad restaurada|استعادة نسخة احتياطية|Резервная копия восстановлена|Sauvegarde restaurée|बैकअप पुनर्स्थापित किया गया
BILLING_CHECKOUT_STARTED|Pago iniciado|بدء عملية الدفع|Оплата начата|Paiement commencé|भुगतान शुरू किया गया
BILLING_CYCLE_RUN|Ciclo de facturación ejecutado|تشغيل دورة الفوترة|Выполнен цикл выставления счетов|Cycle de facturation exécuté|बिलिंग चक्र चलाया गया
BILLING_PAYMENT_AMOUNT_MISMATCH|Pago con importe incorrecto|دفعة بمبلغ غير مطابق|Сумма платежа не совпадает|Paiement d’un montant incorrect|भुगतान की राशि मेल नहीं खाती
BILLING_PAYMENT_DUPLICATE|Pago duplicado|دفعة مكررة|Повторный платёж|Paiement en double|दोहरा भुगतान
BILLING_PAYMENT_RECEIVED|Pago recibido|استلام دفعة|Платёж получен|Paiement reçu|भुगतान प्राप्त हुआ
BILLING_PAYMENT_UNKNOWN_INVOICE|Pago de una factura desconocida|دفعة لفاتورة غير معروفة|Платёж по неизвестному счёту|Paiement d’une facture inconnue|अज्ञात चालान का भुगतान
BILLING_PLAN_CREATED|Plan creado|إنشاء خطة|Тариф создан|Formule créée|प्लान बनाया गया
BILLING_PLAN_UPDATED|Plan actualizado|تحديث خطة|Тариф обновлён|Formule modifiée|प्लान अपडेट किया गया
BILLING_SUBSCRIPTION_CANCELED|Suscripción cancelada|إلغاء اشتراك|Подписка отменена|Abonnement annulé|सदस्यता रद्द की गई
BILLING_SUBSCRIPTION_CREATED|Suscripción creada|إنشاء اشتراك|Подписка создана|Abonnement créé|सदस्यता बनाई गई
BOOKING_CANCELLED|Reserva cancelada|إلغاء حجز|Бронирование отменено|Réservation annulée|बुकिंग रद्द की गई
BOOKING_CREATED|Reserva creada|إنشاء حجز|Создано бронирование|Réservation créée|बुकिंग बनाई गई
BOOKING_HOST_ADDED|Directivo añadido a la agenda|إضافة مدير إلى المواعيد|Руководитель добавлен в расписание|Dirigeant ajouté à l’agenda|निदेशक एजेंडा में जोड़ा गया
BOOKING_HOST_UPDATED|Horario del directivo actualizado|تحديث ساعات المدير|Обновлены часы руководителя|Horaires du dirigeant modifiés|निदेशक का समय अपडेट किया गया
CALENDAR_EVENT_CANCELLED|Evento del calendario cancelado|إلغاء حدث في التقويم|Событие календаря отменено|Événement du calendrier annulé|कैलेंडर कार्यक्रम रद्द किया गया
CALENDAR_EVENT_CREATED|Evento del calendario creado|إنشاء حدث في التقويم|Событие календаря создано|Événement du calendrier créé|कैलेंडर कार्यक्रम बनाया गया
CALL_CENTER_AGENT_ADDED|Agente del centro de llamadas añadido|إضافة موظف لمركز الاتصال|Добавлен оператор колл-центра|Agent du centre d’appels ajouté|कॉल सेंटर एजेंट जोड़ा गया
CALL_CENTER_AGENT_UPDATED|Agente del centro de llamadas actualizado|تحديث موظف مركز الاتصال|Обновлён оператор колл-центра|Agent du centre d’appels modifié|कॉल सेंटर एजेंट अपडेट किया गया
CALL_CENTER_CAMPAIGN_CREATED|Campaña de llamadas creada|إنشاء حملة اتصالات|Создана кампания обзвона|Campagne d’appels créée|कॉल अभियान बनाया गया
CALL_CENTER_CAMPAIGN_UPDATED|Campaña de llamadas actualizada|تحديث حملة اتصالات|Кампания обзвона обновлена|Campagne d’appels modifiée|कॉल अभियान अपडेट किया गया
CALL_CENTER_CONTACTS_IMPORTED|Contactos de llamadas importados|استيراد جهات اتصال للمكالمات|Контакты для обзвона импортированы|Contacts d’appels importés|कॉल संपर्क आयात किए गए
CHAT_MESSAGE_SENT|Mensaje de chat enviado|إرسال رسالة في الدردشة|Отправлено сообщение в чате|Message de chat envoyé|चैट संदेश भेजा गया
CHURN_RISK_RUN|Riesgo de no renovación calculado|حساب خطر عدم التجديد|Рассчитан риск непродления|Risque de non-renouvellement calculé|नवीनीकरण न होने का जोखिम आँका गया
COMMUNITY_POST_DELETED|Publicación de la comunidad eliminada|حذف منشور في المجتمع|Публикация в сообществе удалена|Publication de la communauté supprimée|समुदाय की पोस्ट हटाई गई
COMPANY_PROFILE_DOWNLOADED|Perfil de empresa descargado|تنزيل ملف الشركة|Профиль компании скачан|Profil d’entreprise téléchargé|कंपनी प्रोफ़ाइल डाउनलोड की गई
COMPANY_PROFILE_UPDATED|Perfil de empresa actualizado|تحديث ملف الشركة|Профиль компании обновлён|Profil d’entreprise modifié|कंपनी प्रोफ़ाइल अपडेट की गई
COURSE_CREATED|Curso creado|إنشاء دورة|Курс создан|Formation créée|कोर्स बनाया गया
COURSE_FAILED|Curso no superado|عدم اجتياز الدورة|Курс не сдан|Formation non réussie|कोर्स में असफल
COURSE_OPENED_TO_EXTRANET|Curso abierto también en la Extranet|فتح الدورة على الشبكة الخارجية أيضًا|Курс открыт и в экстранете|Formation ouverte aussi sur l’Extranet|कोर्स एक्स्ट्रानेट पर भी खोला गया
COURSE_PACKAGE_REMOVED|Paquete del curso eliminado|إزالة حزمة الدورة|Пакет курса удалён|Module de formation retiré|कोर्स पैकेज हटाया गया
COURSE_PACKAGE_UPLOADED|Paquete del curso subido|رفع حزمة الدورة|Пакет курса загружен|Module de formation téléversé|कोर्स पैकेज अपलोड किया गया
COURSE_PASSED|Curso superado|اجتياز الدورة|Курс сдан|Formation réussie|कोर्स उत्तीर्ण
CRM_LEAD_FROM_WEBHOOK|Contacto recibido de un sistema externo|عميل محتمل من نظام خارجي|Лид получен из внешней системы|Prospect reçu d’un système externe|बाहरी सिस्टम से लीड मिली
CRM_RELATIONSHIP_CREATED|Relación comercial creada|إنشاء علاقة تجارية|Деловая связь создана|Relation commerciale créée|व्यावसायिक संबंध बनाया गया
CRM_RELATIONSHIP_UPDATED|Relación comercial actualizada|تحديث علاقة تجارية|Деловая связь обновлена|Relation commerciale modifiée|व्यावसायिक संबंध अपडेट किया गया
DATA_IMPORT_CANCELED|Importación cancelada|إلغاء الاستيراد|Импорт отменён|Importation annulée|आयात रद्द किया गया
DATA_IMPORT_CONFIRMED|Importación confirmada|تأكيد الاستيراد|Импорт подтверждён|Importation confirmée|आयात की पुष्टि हुई
DATA_IMPORT_UPLOADED|Archivo de importación subido|رفع ملف للاستيراد|Файл для импорта загружен|Fichier d’importation téléversé|आयात फ़ाइल अपलोड की गई
DIRECTORY_PROMOTED|Contacto del directorio añadido al CRM|إضافة جهة من الدليل إلى CRM|Контакт из справочника добавлен в CRM|Contact de l’annuaire ajouté au CRM|निर्देशिका संपर्क CRM में जोड़ा गया
E2EE_CHAT_STARTED|Chat privado cifrado iniciado|بدء دردشة خاصة مشفّرة|Начат зашифрованный личный чат|Chat privé chiffré commencé|एन्क्रिप्टेड निजी चैट शुरू हुई
E2EE_KEY_CREATED|Clave del chat privado creada|إنشاء مفتاح الدردشة الخاصة|Создан ключ личного чата|Clé du chat privé créée|निजी चैट की कुंजी बनाई गई
E2EE_KEY_RESET|Clave del chat privado restablecida|إعادة تعيين مفتاح الدردشة الخاصة|Ключ личного чата сброшен|Clé du chat privé réinitialisée|निजी चैट की कुंजी रीसेट की गई
EMAIL_DELETED|Correo eliminado|حذف بريد إلكتروني|Письмо удалено|E-mail supprimé|ईमेल हटाया गया
EMAIL_FAILED|Error al enviar el correo|فشل إرسال البريد|Письмо не отправлено|Échec de l’envoi de l’e-mail|ईमेल नहीं भेजा जा सका
EMAIL_SENT|Correo enviado|إرسال بريد إلكتروني|Письмо отправлено|E-mail envoyé|ईमेल भेजा गया
ETHICS_CODE_SIGNED|Código Ético firmado|توقيع مدونة الأخلاقيات|Кодекс этики подписан|Code éthique signé|आचार संहिता पर हस्ताक्षर
ETHICS_REMEDIATION_COMPLETED|Medida correctora completada|إتمام الإجراء التصحيحي|Корректирующая мера выполнена|Mesure corrective terminée|सुधारात्मक कदम पूरा हुआ
ETHICS_SANCTION_CLEARED|Sanción retirada|رفع العقوبة|Санкция снята|Sanction levée|प्रतिबंध हटाया गया
ETHICS_SANCTION_TIER_1|Sanción de nivel 1|عقوبة من المستوى 1|Санкция 1-го уровня|Sanction de niveau 1|स्तर 1 का प्रतिबंध
ETHICS_SANCTION_TIER_2|Sanción de nivel 2 (suspensión)|عقوبة من المستوى 2 (إيقاف)|Санкция 2-го уровня (приостановка)|Sanction de niveau 2 (suspension)|स्तर 2 का प्रतिबंध (निलंबन)
ETHICS_SANCTION_TIER_3|Sanción de nivel 3 (expulsión)|عقوبة من المستوى 3 (طرد)|Санкция 3-го уровня (исключение)|Sanction de niveau 3 (expulsion)|स्तर 3 का प्रतिबंध (निष्कासन)
EXTERNAL_SHARE_CREATED|Enlace externo creado|إنشاء مشاركة خارجية|Внешний доступ создан|Partage externe créé|बाहरी साझाकरण बनाया गया
EXTERNAL_SHARE_REVOKED|Enlace externo revocado|إلغاء مشاركة خارجية|Внешний доступ отозван|Partage externe révoqué|बाहरी साझाकरण रद्द किया गया
FILE_DELETED|Archivo eliminado|حذف ملف|Файл удалён|Fichier supprimé|फ़ाइल हटाई गई
FILE_UPLOADED|Archivo subido|رفع ملف|Файл загружен|Fichier téléversé|फ़ाइल अपलोड की गई
FOLDER_CREATED|Carpeta creada|إنشاء مجلد|Папка создана|Dossier créé|फ़ोल्डर बनाया गया
FOLDER_DELETED|Carpeta eliminada|حذف مجلد|Папка удалена|Dossier supprimé|फ़ोल्डर हटाया गया
FOLDER_PERMISSION_GRANTED|Permiso de carpeta concedido|منح صلاحية لمجلد|Выдан доступ к папке|Accès au dossier accordé|फ़ोल्डर की अनुमति दी गई
GASBIT_ACCESS_APPROVED|Acceso a Gatsbie aprobado|الموافقة على دخول Gatsbie|Доступ к Gatsbie одобрен|Accès à Gatsbie approuvé|Gatsbie की पहुँच स्वीकृत
GASBIT_ACCESS_DENIED|Acceso a Gatsbie denegado|رفض دخول Gatsbie|В доступе к Gatsbie отказано|Accès à Gatsbie refusé|Gatsbie की पहुँच अस्वीकृत
GASBIT_ACCESS_REQUESTED|Acceso a Gatsbie solicitado|طلب دخول Gatsbie|Запрошен доступ к Gatsbie|Accès à Gatsbie demandé|Gatsbie की पहुँच माँगी गई
GASBIT_ACCESS_REVOKED|Acceso a Gatsbie retirado|سحب صلاحية Gatsbie|Доступ к Gatsbie отозван|Accès à Gatsbie retiré|Gatsbie की पहुँच हटाई गई
GASBIT_ENTERED|Entrada en Gatsbie|الدخول إلى Gatsbie|Вход в Gatsbie|Entrée dans Gatsbie|Gatsbie में प्रवेश
GASBIT_ENTRY_REFUSED|Entrada en Gatsbie rechazada|رفض الدخول إلى Gatsbie|Во входе в Gatsbie отказано|Entrée dans Gatsbie refusée|Gatsbie में प्रवेश अस्वीकृत
GDPR_ACCESS_EXPORT|Datos personales exportados (RGPD)|تصدير البيانات الشخصية (GDPR)|Экспорт персональных данных (GDPR)|Données personnelles exportées (RGPD)|व्यक्तिगत डेटा निर्यात (GDPR)
GDPR_REQUEST_CREATED|Solicitud de privacidad creada|إنشاء طلب خصوصية|Создан запрос о данных|Demande de confidentialité créée|गोपनीयता अनुरोध बनाया गया
GDPR_REQUEST_DECIDED|Solicitud de privacidad resuelta|البت في طلب خصوصية|Запрос о данных рассмотрен|Demande de confidentialité traitée|गोपनीयता अनुरोध पर निर्णय
GOOGLE_CALENDAR_CONNECTED|Google Calendar conectado|ربط تقويم Google|Подключён Google Календарь|Google Agenda connecté|Google कैलेंडर जोड़ा गया
GOOGLE_CALENDAR_DISCONNECTED|Google Calendar desconectado|فصل تقويم Google|Отключён Google Календарь|Google Agenda déconnecté|Google कैलेंडर डिस्कनेक्ट किया गया
INTRANET_ACCESS_APPROVED|Acceso a la intranet aprobado|الموافقة على دخول الإنترانت|Доступ в интранет одобрен|Accès à l’intranet approuvé|इंट्रानेट की पहुँच स्वीकृत
INTRANET_ACCESS_REJECTED|Acceso a la intranet rechazado|رفض دخول الإنترانت|В доступе в интранет отказано|Accès à l’intranet refusé|इंट्रानेट की पहुँच अस्वीकृत
INTRANET_ACCESS_REQUESTED|Acceso a la intranet solicitado|طلب دخول الإنترانت|Запрошен доступ в интранет|Accès à l’intranet demandé|इंट्रानेट की पहुँच माँगी गई
ITEM_PURGED|Elemento eliminado definitivamente|حذف عنصر نهائيًا|Элемент удалён навсегда|Élément supprimé définitivement|आइटम स्थायी रूप से हटाया गया
ITEM_RESTORED|Elemento restaurado|استعادة عنصر|Элемент восстановлен|Élément restauré|आइटम पुनर्स्थापित किया गया
KYC_AUTO_VALIDATION|Validación KYC automática|تحقق تلقائي (KYC)|Автоматическая проверка KYC|Validation KYC automatique|स्वचालित KYC सत्यापन
KYC_DOCUMENT_DOWNLOADED|Documento KYC descargado|تنزيل مستند KYC|Документ KYC скачан|Document KYC téléchargé|KYC दस्तावेज़ डाउनलोड किया गया
KYC_DOCUMENT_UPLOADED|Documento KYC subido|رفع مستند KYC|Документ KYC загружен|Document KYC téléversé|KYC दस्तावेज़ अपलोड किया गया
KYC_MEMBERSHIP_SAVED|Membresía elegida en el registro|اختيار العضوية أثناء التسجيل|Членство выбрано при регистрации|Adhésion choisie à l’inscription|पंजीकरण में सदस्यता चुनी गई
KYC_PERSON_ADDED|Persona añadida a la empresa|إضافة شخص إلى الشركة|В компанию добавлено лицо|Personne ajoutée à l’entreprise|कंपनी में व्यक्ति जोड़ा गया
KYC_PERSON_DECLARED|Persona declarada por la empresa|إفصاح الشركة عن شخص|Компания указала лицо|Personne déclarée par l’entreprise|कंपनी ने व्यक्ति घोषित किया
KYC_PERSON_ERASED|Datos de una persona borrados|محو بيانات شخص|Данные лица стёрты|Données d’une personne effacées|व्यक्ति का डेटा मिटाया गया
KYC_PERSON_REMOVED|Persona quitada de la empresa|إزالة شخص من الشركة|Лицо удалено из компании|Personne retirée de l’entreprise|कंपनी से व्यक्ति हटाया गया
KYC_PERSON_WITHDRAWN|Persona retirada por la empresa|سحب الشركة لشخص|Компания отозвала лицо|Personne retirée par l’entreprise elle-même|कंपनी ने व्यक्ति को वापस लिया
KYC_PRE_REGISTRATION|Empresa registrada|تسجيل شركة|Компания зарегистрирована|Entreprise inscrite|कंपनी पंजीकृत हुई
KYC_REGISTRATION_RESUMED|Registro retomado|استئناف التسجيل|Регистрация возобновлена|Inscription reprise|पंजीकरण फिर शुरू हुआ
KYC_SCREENING_AUTOMATIC|Comprobación automática de listas|فحص تلقائي للقوائم|Автоматическая проверка по спискам|Vérification automatique des listes|सूचियों की स्वचालित जाँच
KYC_SCREENING_RECORDED|Comprobación de listas registrada|تسجيل نتيجة فحص القوائم|Результат проверки по спискам записан|Vérification des listes enregistrée|सूची जाँच दर्ज की गई
KYC_SUBMITTED|Solicitud de empresa enviada|إرسال طلب الشركة|Заявка компании отправлена|Demande de l’entreprise envoyée|कंपनी का आवेदन भेजा गया
KYC_TAX_ID_CORRECTED|NIF de la empresa corregido|تصحيح الرقم الضريبي|Налоговый номер исправлен|Numéro fiscal corrigé|कर पहचान संख्या सुधारी गई
LIST_LOGIN_EVENTS|Mapa de accesos consultado|عرض خريطة تسجيلات الدخول|Просмотрена карта входов|Carte des connexions consultée|लॉगिन मानचित्र देखा गया
LOGIN_FAILED|Inicio de sesión fallido|فشل تسجيل الدخول|Неудачный вход|Échec de connexion|साइन इन विफल
LOGIN_SUCCESS|Inicio de sesión correcto|تسجيل دخول ناجح|Успешный вход|Connexion réussie|साइन इन सफल
LOGOUT|Sesión cerrada|تسجيل الخروج|Выход|Déconnexion|साइन आउट
LOGOUT_EVERYWHERE|Sesión cerrada en todos los dispositivos|تسجيل الخروج من كل الأجهزة|Выход на всех устройствах|Déconnexion de tous les appareils|सभी डिवाइस से साइन आउट
MEETING_GUEST_ADMITTED|Invitado admitido en la reunión|قبول ضيف في الاجتماع|Гость допущен на встречу|Invité admis à la réunion|मीटिंग में अतिथि को प्रवेश दिया गया
MEETING_MEMBER_ADMITTED|Miembro admitido en la reunión|قبول عضو في الاجتماع|Участник допущен на встречу|Membre admis à la réunion|मीटिंग में सदस्य को प्रवेश दिया गया
MEETING_RECORDING_DELETED|Grabación de reunión eliminada|حذف تسجيل اجتماع|Запись встречи удалена|Enregistrement de réunion supprimé|मीटिंग रिकॉर्डिंग हटाई गई
MEETING_RECORDING_SAVED|Grabación de reunión guardada|حفظ تسجيل اجتماع|Запись встречи сохранена|Enregistrement de réunion sauvegardé|मीटिंग रिकॉर्डिंग सहेजी गई
MEETING_RECORDING_VIEWED|Grabación de reunión vista|مشاهدة تسجيل اجتماع|Запись встречи просмотрена|Enregistrement de réunion consulté|मीटिंग रिकॉर्डिंग देखी गई
MEMBERSHIP_SHARES_EXPORTED|Reparto de membresías exportado|تصدير توزيع العضويات|Распределение взносов экспортировано|Répartition des adhésions exportée|सदस्यता बँटवारा निर्यात किया गया
METALINK_CREATED|MetaLink creado|إنشاء MetaLink|MetaLink создан|MetaLink créé|MetaLink बनाया गया
METALINK_DELETED|MetaLink eliminado|حذف MetaLink|MetaLink удалён|MetaLink supprimé|MetaLink हटाया गया
METALINK_DOWNLOADED|Archivo descargado por MetaLink|تنزيل ملف عبر MetaLink|Файл скачан по MetaLink|Fichier téléchargé via MetaLink|MetaLink से फ़ाइल डाउनलोड की गई
MFA_DISABLED|Verificación en dos pasos desactivada|إيقاف التحقق بخطوتين|Двухэтапный вход отключён|Double authentification désactivée|दो-चरणीय सत्यापन बंद किया गया
MFA_ENABLED|Verificación en dos pasos activada|تفعيل التحقق بخطوتين|Двухэтапный вход включён|Double authentification activée|दो-चरणीय सत्यापन चालू किया गया
MFA_SETUP_REQUIRED|Verificación en dos pasos obligatoria|التحقق بخطوتين مطلوب|Требуется двухэтапный вход|Double authentification requise|दो-चरणीय सत्यापन आवश्यक
MFA_TOTP_REMOVED|Aplicación de autenticación quitada|إزالة تطبيق المصادقة|Приложение-аутентификатор удалено|Application d’authentification retirée|प्रमाणक ऐप हटाया गया
MFA_WEBAUTHN_ADDED|Llave de seguridad añadida|إضافة مفتاح أمان|Ключ безопасности добавлен|Clé de sécurité ajoutée|सुरक्षा कुंजी जोड़ी गई
MFA_WEBAUTHN_FAILED|Llave de seguridad rechazada|فشل مفتاح الأمان|Ключ безопасности не принят|Clé de sécurité refusée|सुरक्षा कुंजी विफल
MFA_WEBAUTHN_LOGIN|Acceso con llave de seguridad|دخول بمفتاح أمان|Вход по ключу безопасности|Connexion par clé de sécurité|सुरक्षा कुंजी से साइन इन
MFA_WEBAUTHN_REMOVED|Llave de seguridad quitada|إزالة مفتاح أمان|Ключ безопасности удалён|Clé de sécurité retirée|सुरक्षा कुंजी हटाई गई
NDA_ACCEPTED|Acuerdo de confidencialidad aceptado|قبول اتفاقية السرية|Соглашение о конфиденциальности принято|Accord de confidentialité accepté|गोपनीयता समझौता स्वीकार किया गया
ORGANIZATION_APPROVED|Empresa aprobada|الموافقة على شركة|Компания одобрена|Entreprise approuvée|कंपनी स्वीकृत
ORGANIZATION_CREATED|Empresa añadida|إضافة شركة|Компания добавлена|Entreprise ajoutée|कंपनी जोड़ी गई
ORGANIZATION_REJECTED|Empresa rechazada|رفض شركة|Компания отклонена|Entreprise refusée|कंपनी अस्वीकृत
ORGANIZATION_STATUS_CHANGED|Estado de la empresa cambiado|تغيير حالة الشركة|Статус компании изменён|Statut de l’entreprise modifié|कंपनी की स्थिति बदली गई
OWN_DATA_EXPORTED|Datos propios descargados|تنزيل البيانات الشخصية|Скачаны собственные данные|Données personnelles téléchargées|अपना डेटा डाउनलोड किया
PASSWORD_CHANGED|Contraseña cambiada|تغيير كلمة المرور|Пароль изменён|Mot de passe modifié|पासवर्ड बदला गया
PASSWORD_CHANGE_FAILED|Error al cambiar la contraseña|فشل تغيير كلمة المرور|Не удалось изменить пароль|Échec du changement de mot de passe|पासवर्ड बदलना विफल
PASSWORD_RESET_COMPLETED|Contraseña restablecida|إتمام إعادة تعيين كلمة المرور|Пароль сброшен|Mot de passe réinitialisé|पासवर्ड रीसेट पूरा हुआ
PASSWORD_RESET_EMAIL_FAILED|Error al enviar el correo de contraseña|فشل إرسال بريد كلمة المرور|Письмо для сброса пароля не отправлено|Échec de l’e-mail de réinitialisation|पासवर्ड रीसेट ईमेल विफल
PASSWORD_RESET_REQUESTED|Restablecimiento de contraseña solicitado|طلب إعادة تعيين كلمة المرور|Запрошен сброс пароля|Réinitialisation du mot de passe demandée|पासवर्ड रीसेट का अनुरोध
PDF_DELETED|PDF eliminado|حذف ملف PDF|PDF удалён|PDF supprimé|PDF हटाई गई
PDF_DOWNLOADED|PDF descargado|تنزيل ملف PDF|PDF скачан|PDF téléchargé|PDF डाउनलोड की गई
PDF_DOWNLOAD_BLOCKED|Descarga de PDF protegido bloqueada|منع تنزيل ملف PDF محمي|Скачивание защищённого PDF заблокировано|Téléchargement d’un PDF protégé bloqué|सुरक्षित PDF का डाउनलोड रोका गया
PDF_REPLACED|Archivo PDF reemplazado|استبدال ملف PDF|Файл PDF заменён|Fichier PDF remplacé|PDF फ़ाइल बदली गई
PDF_SECTION_ACCESS_SET|Acceso a sección de PDF cambiado|تغيير الوصول إلى قسم PDF|Изменён доступ к разделу PDF|Accès à une section PDF modifié|PDF अनुभाग की पहुँच बदली गई
PDF_SECTION_CREATED|Sección de PDF creada|إنشاء قسم PDF|Создан раздел PDF|Section PDF créée|PDF अनुभाग बनाया गया
PDF_SECTION_DELETED|Sección de PDF eliminada|حذف قسم PDF|Удалён раздел PDF|Section PDF supprimée|PDF अनुभाग हटाया गया
PDF_SECTION_UPDATED|Sección de PDF modificada|تعديل قسم PDF|Изменён раздел PDF|Section PDF modifiée|PDF अनुभाग बदला गया
PDF_UPDATED|PDF renombrado o movido|إعادة تسمية ملف PDF أو نقله|PDF переименован или перемещён|PDF renommé ou déplacé|PDF का नाम बदला या ले जाई गई
PDF_UPLOADED|PDF subido|رفع ملف PDF|PDF загружен|PDF importé|PDF अपलोड की गई
PDF_VIEWED|PDF abierto|فتح ملف PDF|PDF открыт|PDF ouvert|PDF खोली गई
PDF_WATERMARK_SKIPPED|PDF protegido abierto sin marca de agua|فتح ملف PDF محمي دون علامة مائية|Защищённый PDF открыт без водяного знака|PDF protégé ouvert sans filigrane|सुरक्षित PDF बिना वॉटरमार्क खोली गई
PORTFOLIO_GUIDE_UPDATED|Guía de venta actualizada|تحديث دليل البيع|Обновлено руководство по продаже|Guide de vente modifié|बिक्री गाइड अपडेट की गई
PRIVACY_ACCEPTED|Política de privacidad aceptada|قبول سياسة الخصوصية|Политика конфиденциальности принята|Politique de confidentialité acceptée|गोपनीयता नीति स्वीकार की गई
PRIVACY_WITHDRAWN|Consentimiento de privacidad retirado|سحب الموافقة على الخصوصية|Согласие на обработку отозвано|Consentement de confidentialité retiré|गोपनीयता सहमति वापस ली गई
PROFILE_PHOTO_REMOVED|Foto de perfil quitada|إزالة صورة الملف الشخصي|Фото профиля удалено|Photo de profil retirée|प्रोफ़ाइल फ़ोटो हटाई गई
PROFILE_PHOTO_UPDATED|Foto de perfil actualizada|تحديث صورة الملف الشخصي|Фото профиля обновлено|Photo de profil modifiée|प्रोफ़ाइल फ़ोटो अपडेट की गई
PROJECT_CREATED|Proyecto creado|إنشاء مشروع|Проект создан|Projet créé|परियोजना बनाई गई
PROJECT_PARTNER_LINKED|Socio vinculado al proyecto|ربط شريك بالمشروع|К проекту привязан партнёр|Partenaire lié au projet|परियोजना से भागीदार जोड़ा गया
PROJECT_UPDATED|Proyecto actualizado|تحديث مشروع|Проект обновлён|Projet modifié|परियोजना अपडेट की गई
PROVISIONING_CREATE|Cuenta creada en un servicio externo|إنشاء حساب في خدمة خارجية|Создан аккаунт во внешнем сервисе|Compte créé dans un service externe|बाहरी सेवा में खाता बनाया गया
PROVISIONING_FAILED|Error en la cuenta de un servicio externo|فشل حساب في خدمة خارجية|Ошибка аккаунта во внешнем сервисе|Échec du compte dans un service externe|बाहरी सेवा का खाता विफल
PROVISIONING_SUSPEND|Cuenta suspendida en un servicio externo|إيقاف حساب في خدمة خارجية|Аккаунт во внешнем сервисе приостановлен|Compte suspendu dans un service externe|बाहरी सेवा का खाता निलंबित
PUSH_SUBSCRIBED|Avisos del dispositivo activados|تفعيل إشعارات الجهاز|Уведомления на устройстве включены|Alertes de l’appareil activées|डिवाइस सूचनाएँ चालू की गईं
PUSH_UNSUBSCRIBED|Avisos del dispositivo desactivados|إيقاف إشعارات الجهاز|Уведомления на устройстве отключены|Alertes de l’appareil désactivées|डिवाइस सूचनाएँ बंद की गईं
RECEIVED_FILE_REVIEWED|Archivo recibido revisado|مراجعة ملف مستلم|Полученный файл проверен|Fichier reçu examiné|प्राप्त फ़ाइल की समीक्षा हुई
REGISTRATION_IDENTITY_VERIFIED|Identidad verificada en el registro|التحقق من الهوية عند التسجيل|Личность подтверждена при регистрации|Identité vérifiée à l’inscription|पंजीकरण में पहचान सत्यापित
SHARED_FILE_DOWNLOADED|Archivo compartido descargado|تنزيل ملف مشترك|Общий файл скачан|Fichier partagé téléchargé|साझा फ़ाइल डाउनलोड की गई
SSO_ACCOUNT_LINKED|Cuenta de Google o Microsoft vinculada|ربط حساب Google أو Microsoft|Привязан аккаунт Google или Microsoft|Compte Google ou Microsoft lié|Google या Microsoft खाता जोड़ा गया
SSO_ACCOUNT_UNLINKED|Cuenta de Google o Microsoft desvinculada|إلغاء ربط حساب Google أو Microsoft|Аккаунт Google или Microsoft отвязан|Compte Google ou Microsoft dissocié|Google या Microsoft खाता हटाया गया
SSO_LOGIN_REJECTED|Acceso con Google o Microsoft rechazado|رفض الدخول عبر Google أو Microsoft|Вход через Google или Microsoft отклонён|Connexion Google ou Microsoft refusée|Google या Microsoft साइन इन अस्वीकृत
SUBMISSION_UPLOADED|Documento enviado por un miembro|رفع مستند من عضو|Участник отправил документ|Document envoyé par un membre|सदस्य ने दस्तावेज़ भेजा
SUPPORT_REQUEST|Solicitud de ayuda|طلب دعم|Запрос в поддержку|Demande d’assistance|सहायता अनुरोध
USER_AUTO_SUSPENDED|Usuario suspendido automáticamente|إيقاف مستخدم تلقائيًا|Пользователь автоматически приостановлен|Utilisateur suspendu automatiquement|उपयोगकर्ता स्वतः निलंबित
USER_CREATED|Usuario creado|إنشاء مستخدم|Пользователь создан|Utilisateur créé|उपयोगकर्ता बनाया गया
USER_DATA_EXPORTED|Datos de un usuario exportados|تصدير بيانات مستخدم|Данные пользователя экспортированы|Données d’un utilisateur exportées|उपयोगकर्ता का डेटा निर्यात किया गया
USER_ERASED|Datos de un usuario borrados|محو بيانات مستخدم|Данные пользователя стёрты|Données d’un utilisateur effacées|उपयोगकर्ता का डेटा मिटाया गया
USER_STATUS_CHANGED|Estado del usuario cambiado|تغيير حالة المستخدم|Статус пользователя изменён|Statut de l’utilisateur modifié|उपयोगकर्ता की स्थिति बदली गई
VAULT_BULK_ACCESS_BLOCKED|Descarga masiva de la bóveda bloqueada|حظر وصول جماعي إلى الخزنة|Массовый доступ к хранилищу заблокирован|Accès massif au coffre bloqué|वॉल्ट तक थोक पहुँच रोकी गई
VAULT_KEY_MIGRATION|Claves de la bóveda renovadas|ترحيل مفاتيح الخزنة|Ключи хранилища обновлены|Clés du coffre renouvelées|वॉल्ट की कुंजियाँ बदली गईं
VAULT_UNAUTHORIZED_ATTEMPT|Intento no autorizado en la bóveda|محاولة غير مصرح بها للخزنة|Попытка доступа к хранилищу без прав|Tentative non autorisée sur le coffre|वॉल्ट में अनधिकृत प्रयास
VAULT_WATERMARK_SKIPPED|Documento de la bóveda sin marca de agua|مستند من الخزنة بلا علامة مائية|Документ хранилища без водяного знака|Document du coffre sans filigrane|वॉल्ट दस्तावेज़ बिना वॉटरमार्क
VIDEO_BIO_DELETED|Vídeo de presentación eliminado|حذف فيديو التعريف|Видеопрезентация удалена|Vidéo de présentation supprimée|परिचय वीडियो हटाया गया
VIDEO_BIO_READY|Vídeo de presentación listo|فيديو التعريف جاهز|Видеопрезентация готова|Vidéo de présentation prête|परिचय वीडियो तैयार
VIDEO_BIO_UPDATED|Vídeo de presentación actualizado|تحديث فيديو التعريف|Видеопрезентация обновлена|Vidéo de présentation modifiée|परिचय वीडियो अपडेट किया गया
VIDEO_BIO_UPLOAD_STARTED|Subida del vídeo de presentación iniciada|بدء رفع فيديو التعريف|Начата загрузка видеопрезентации|Envoi de la vidéo de présentation commencé|परिचय वीडियो अपलोड शुरू हुआ
VIDEO_SFU_TOKEN_ISSUED|Acceso a una videollamada concedido|منح دخول إلى مكالمة فيديو|Выдан доступ к видеозвонку|Accès à un appel vidéo accordé|वीडियो कॉल में प्रवेश दिया गया
WEBHOOK_SIGNATURE_REJECTED|Aviso externo rechazado (firma no válida)|رفض إشعار خارجي (توقيع غير صالح)|Внешнее уведомление отклонено (неверная подпись)|Notification externe refusée (signature invalide)|बाहरी सूचना अस्वीकृत (अमान्य हस्ताक्षर)
WORKFLOW_CREATED|Solicitud de aprobación creada|إنشاء طلب موافقة|Запрос на согласование создан|Demande d’approbation créée|स्वीकृति अनुरोध बनाया गया
WORKFLOW_STATUS_CHANGED|Estado de la solicitud cambiado|تغيير حالة الطلب|Статус запроса изменён|Statut de la demande modifié|अनुरोध की स्थिति बदली गई
WORKFLOW_STEP_DECIDED|Solicitud de aprobación respondida|الرد على طلب موافقة|Запрос на согласование рассмотрен|Demande d’approbation traitée|स्वीकृति अनुरोध का उत्तर दिया गया
ZX_ACTION_CONVERTRFQ|Petición convertida en presupuesto|تحويل الطلب إلى عرض سعر|Запрос преобразован в предложение|Demande convertie en devis|अनुरोध को कोटेशन में बदला गया
ZX_B2B_ACCEPTED|Reunión de negocios aceptada|قبول اجتماع عمل|Деловая встреча принята|Rendez-vous d’affaires accepté|व्यावसायिक बैठक स्वीकार की गई
ZX_B2B_CANCELLED|Reunión de negocios cancelada|إلغاء اجتماع عمل|Деловая встреча отменена|Rendez-vous d’affaires annulé|व्यावसायिक बैठक रद्द की गई
ZX_B2B_DECLINED|Reunión de negocios rechazada|رفض اجتماع عمل|Деловая встреча отклонена|Rendez-vous d’affaires décliné|व्यावसायिक बैठक अस्वीकार की गई
ZX_B2B_REQUESTED|Reunión de negocios solicitada|طلب اجتماع عمل|Запрошена деловая встреча|Rendez-vous d’affaires demandé|व्यावसायिक बैठक का अनुरोध
ZX_CLOCK|Fichaje registrado|تسجيل الحضور أو الانصراف|Отметка рабочего времени|Pointage enregistré|उपस्थिति दर्ज की गई
ZX_CONTACT_CREATED|Contacto creado|إنشاء جهة اتصال|Контакт создан|Contact créé|संपर्क बनाया गया
ZX_CONTACT_UPDATED|Contacto actualizado|تحديث جهة اتصال|Контакт обновлён|Contact modifié|संपर्क अपडेट किया गया
ZX_CUSTOMER_ADDRESS_UPDATED|Dirección del cliente actualizada|تحديث عنوان العميل|Адрес клиента обновлён|Adresse du client modifiée|ग्राहक का पता अपडेट किया गया
ZX_DISTRIBUTOR_CREATED|Distribuidor creado|إنشاء موزّع|Дистрибьютор создан|Distributeur créé|वितरक बनाया गया
ZX_DISTRIBUTOR_UPDATED|Distribuidor actualizado|تحديث موزّع|Дистрибьютор обновлён|Distributeur modifié|वितरक अपडेट किया गया
ZX_EVENT_JOINED_ONLINE|Asistencia en línea a un evento|حضور فعالية عبر الإنترنت|Онлайн-участие в мероприятии|Participation en ligne à un événement|कार्यक्रम में ऑनलाइन शामिल हुए
ZX_EXPORT|Datos exportados|تصدير بيانات|Данные экспортированы|Données exportées|डेटा निर्यात किया गया
ZX_FILE_ADDED|Archivo adjuntado|إرفاق ملف|Файл прикреплён|Fichier joint|फ़ाइल संलग्न की गई
ZX_FILE_DOWNLOADED|Archivo adjunto descargado|تنزيل ملف مرفق|Вложение скачано|Pièce jointe téléchargée|संलग्न फ़ाइल डाउनलोड की गई
ZX_INVOICE_CANCELLED|Factura anulada|إلغاء فاتورة|Счёт аннулирован|Facture annulée|चालान रद्द किया गया
ZX_INVOICE_EMAILED|Factura enviada por correo|إرسال فاتورة بالبريد|Счёт отправлен по почте|Facture envoyée par e-mail|चालान ईमेल किया गया
ZX_INVOICE_ISSUED|Factura emitida|إصدار فاتورة|Счёт выставлен|Facture émise|चालान जारी किया गया
ZX_INVOICE_PAID|Factura pagada|سداد فاتورة|Счёт оплачен|Facture payée|चालान का भुगतान हुआ
ZX_INVOICE_PDF|PDF de factura descargado|تنزيل فاتورة PDF|Скачан PDF счёта|PDF de la facture téléchargé|चालान का PDF डाउनलोड किया गया
ZX_INVOICE_REFUNDED|Factura reembolsada|رد مبلغ فاتورة|Возврат по счёту|Facture remboursée|चालान की राशि लौटाई गई
ZX_ONBOARDING_ACCOUNTS|Cuentas de un nuevo empleado creadas|إنشاء حسابات موظف جديد|Созданы аккаунты нового сотрудника|Comptes d’un nouvel employé créés|नए कर्मचारी के खाते बनाए गए
ZX_ORDER_STATUS|Estado del pedido cambiado|تغيير حالة طلب الشراء|Статус заказа изменён|Statut de la commande modifié|ऑर्डर की स्थिति बदली गई
ZX_POS_SALE|Venta en tienda|عملية بيع في المتجر|Продажа в магазине|Vente en magasin|दुकान में बिक्री
ZX_PRODUCT_CREATED|Producto creado|إنشاء منتج|Товар создан|Produit créé|उत्पाद बनाया गया
ZX_PRODUCT_UPDATED|Producto actualizado|تحديث منتج|Товар обновлён|Produit modifié|उत्पाद अपडेट किया गया
ZX_QUOTE_ACCEPTED|Presupuesto aceptado|قبول عرض سعر|Предложение принято|Devis accepté|कोटेशन स्वीकार किया गया
ZX_QUOTE_CREATED|Presupuesto creado|إنشاء عرض سعر|Предложение создано|Devis créé|कोटेशन बनाया गया
ZX_QUOTE_EMAILED|Presupuesto enviado por correo|إرسال عرض سعر بالبريد|Предложение отправлено по почте|Devis envoyé par e-mail|कोटेशन ईमेल किया गया
ZX_QUOTE_PDF|PDF de presupuesto descargado|تنزيل عرض سعر PDF|Скачан PDF предложения|PDF du devis téléchargé|कोटेशन का PDF डाउनलोड किया गया
ZX_QUOTE_REJECTED|Presupuesto rechazado|رفض عرض سعر|Предложение отклонено|Devis refusé|कोटेशन अस्वीकार किया गया
ZX_QUOTE_SENT|Presupuesto enviado|إرسال عرض سعر|Предложение отправлено|Devis envoyé|कोटेशन भेजा गया
ZX_QUOTE_UPDATED|Presupuesto actualizado|تحديث عرض سعر|Предложение обновлено|Devis modifié|कोटेशन अपडेट किया गया
ZX_RECORD_CREATED|Registro creado|إنشاء سجل|Запись создана|Enregistrement créé|रिकॉर्ड बनाया गया
ZX_RECORD_STATUS|Estado del registro cambiado|تغيير حالة السجل|Статус записи изменён|Statut de l’enregistrement modifié|रिकॉर्ड की स्थिति बदली गई
ZX_RECORD_UPDATED|Registro actualizado|تحديث سجل|Запись обновлена|Enregistrement modifié|रिकॉर्ड अपडेट किया गया
ZX_TERMINAL_PAYMENT_CANCELLED|Pago con tarjeta cancelado|إلغاء دفع بالبطاقة|Оплата картой отменена|Paiement par carte annulé|कार्ड भुगतान रद्द किया गया
ZX_TERMINAL_PAYMENT_STARTED|Pago con tarjeta iniciado|بدء دفع بالبطاقة|Оплата картой начата|Paiement par carte commencé|कार्ड भुगतान शुरू हुआ
ZX_VEHICLE_POSITION|Posición del vehículo registrada|تسجيل موقع المركبة|Положение транспорта записано|Position du véhicule enregistrée|वाहन की स्थिति दर्ज की गई
`
const LANGUAGES = ['es', 'ar', 'ru', 'fr', 'hi']
const NAMES = new Map(ROWS.trim().split(/\r?\n/).map((line) => {
  const [code, ...names] = line.split('|')
  return [code, names]
}))

/** The translated name of an audit action, or undefined (English, or an action not listed yet). */
export const auditActionName = (action, language) => NAMES.get(action)?.[LANGUAGES.indexOf(language)]
