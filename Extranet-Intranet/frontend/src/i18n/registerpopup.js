// Pop-ups after registering a company, after sending it for approval, and when signing in before approval.
// English key -> [es, ar, ru, fr, hi].
const TEXTS = {
  'You have registered successfully': [
    'Se ha registrado correctamente',
    'تم تسجيلك بنجاح',
    'Вы успешно зарегистрировались',
    'Votre inscription a bien été enregistrée',
    'आपका पंजीकरण सफलतापूर्वक हो गया है',
  ],
  'We have emailed you a private link to this page, so you can continue later.': [
    'Le hemos enviado por correo un enlace privado a esta página para que pueda continuar más tarde.',
    'أرسلنا إليك بالبريد الإلكتروني رابطًا خاصًا لهذه الصفحة لتتمكن من المتابعة لاحقًا.',
    'Мы отправили вам по электронной почте личную ссылку на эту страницу, чтобы вы могли продолжить позже.',
    'Nous vous avons envoyé par e-mail un lien privé vers cette page pour continuer plus tard.',
    'हमने आपको इस पेज का निजी लिंक ईमेल किया है, ताकि आप बाद में जारी रख सकें।',
  ],
  'Next step: upload the documents below and press “Send application”. Our administrator will then review it.': [
    'Siguiente paso: suba los documentos de abajo y pulse «Enviar solicitud». Después, nuestro administrador la revisará.',
    'الخطوة التالية: ارفع المستندات أدناه واضغط «إرسال الطلب». بعد ذلك سيراجعه المسؤول لدينا.',
    'Следующий шаг: загрузите документы ниже и нажмите «Отправить заявку». Затем наш администратор её проверит.',
    'Étape suivante : téléversez les documents ci-dessous et cliquez sur « Envoyer la demande ». Notre administrateur l’examinera ensuite.',
    'अगला चरण: नीचे दस्तावेज़ अपलोड करें और “आवेदन भेजें” दबाएँ। इसके बाद हमारे व्यवस्थापक इसकी समीक्षा करेंगे।',
  ],
  'Continue': ['Continuar', 'متابعة', 'Продолжить', 'Continuer', 'जारी रखें'],
  'Understood': ['Entendido', 'حسنًا، فهمت', 'Понятно', 'J’ai compris', 'समझ गया'],
  'Your application has been sent for approval': [
    'Su solicitud se ha enviado para su aprobación',
    'تم إرسال طلبك للموافقة عليه',
    'Ваша заявка отправлена на утверждение',
    'Votre demande a été envoyée pour approbation',
    'आपका आवेदन स्वीकृति के लिए भेज दिया गया है',
  ],
  'Thank you. Our administrator will now review your company and documents.': [
    'Gracias. Nuestro administrador revisará ahora su empresa y sus documentos.',
    'شكرًا لك. سيراجع المسؤول لدينا الآن شركتك ومستنداتك.',
    'Спасибо. Теперь наш администратор проверит вашу компанию и документы.',
    'Merci. Notre administrateur va maintenant examiner votre entreprise et vos documents.',
    'धन्यवाद। अब हमारे व्यवस्थापक आपकी कंपनी और दस्तावेज़ों की समीक्षा करेंगे।',
  ],
  'Please be patient: you cannot sign in yet. As soon as your company is approved, we will email you the link to sign in.': [
    'Le rogamos paciencia: todavía no puede iniciar sesión. En cuanto se apruebe su empresa, le enviaremos por correo el enlace para entrar.',
    'نرجو التحلي بالصبر: لا يمكنك تسجيل الدخول بعد. فور الموافقة على شركتك سنرسل إليك رابط تسجيل الدخول بالبريد الإلكتروني.',
    'Пожалуйста, наберитесь терпения: войти пока нельзя. Как только вашу компанию одобрят, мы пришлём вам ссылку для входа.',
    'Merci de patienter : vous ne pouvez pas encore vous connecter. Dès que votre entreprise sera approuvée, nous vous enverrons le lien de connexion par e-mail.',
    'कृपया धैर्य रखें: आप अभी साइन इन नहीं कर सकते। आपकी कंपनी स्वीकृत होते ही हम आपको साइन इन का लिंक ईमेल करेंगे।',
  ],
  'Your registration is waiting for approval': [
    'Su registro está pendiente de aprobación',
    'تسجيلك بانتظار الموافقة',
    'Ваша регистрация ожидает утверждения',
    'Votre inscription est en attente d’approbation',
    'आपका पंजीकरण स्वीकृति की प्रतीक्षा में है',
  ],
  'Your company is registered and our administrator is reviewing it.': [
    'Su empresa está registrada y nuestro administrador la está revisando.',
    'شركتك مسجلة والمسؤول لدينا يراجعها الآن.',
    'Ваша компания зарегистрирована, и наш администратор её проверяет.',
    'Votre entreprise est inscrite et notre administrateur l’examine.',
    'आपकी कंपनी पंजीकृत है और हमारे व्यवस्थापक इसकी समीक्षा कर रहे हैं।',
  ],
  'Please be patient: you can sign in as soon as it is approved. We will email you when it is ready.': [
    'Le rogamos paciencia: podrá iniciar sesión en cuanto se apruebe. Le avisaremos por correo cuando esté lista.',
    'نرجو التحلي بالصبر: يمكنك تسجيل الدخول فور الموافقة. سنرسل إليك رسالة بالبريد الإلكتروني عندما يصبح جاهزًا.',
    'Пожалуйста, наберитесь терпения: вы сможете войти сразу после одобрения. Мы сообщим вам по электронной почте, когда всё будет готово.',
    'Merci de patienter : vous pourrez vous connecter dès qu’elle sera approuvée. Nous vous préviendrons par e-mail.',
    'कृपया धैर्य रखें: स्वीकृति मिलते ही आप साइन इन कर सकेंगे। तैयार होने पर हम आपको ईमेल करेंगे।',
  ],
  'Your registration is not finished yet': [
    'Su registro aún no está terminado',
    'لم يكتمل تسجيلك بعد',
    'Ваша регистрация ещё не завершена',
    'Votre inscription n’est pas encore terminée',
    'आपका पंजीकरण अभी पूरा नहीं हुआ है',
  ],
  'Complete the missing details and upload your documents below, then press “Send application”.': [
    'Complete los datos que faltan y suba sus documentos abajo; después pulse «Enviar solicitud».',
    'أكمل البيانات الناقصة وارفع مستنداتك أدناه، ثم اضغط «إرسال الطلب».',
    'Заполните недостающие данные и загрузите документы ниже, затем нажмите «Отправить заявку».',
    'Complétez les informations manquantes et téléversez vos documents ci-dessous, puis appuyez sur « Envoyer la demande ».',
    'नीचे बची हुई जानकारी भरें और अपने दस्तावेज़ अपलोड करें, फिर “आवेदन भेजें” दबाएँ।',
  ],
  'Our administrator can only review your company after you send it.': [
    'Nuestro administrador solo podrá revisar su empresa cuando la envíe.',
    'لا يمكن للمسؤول مراجعة شركتك إلا بعد إرسالها.',
    'Наш администратор сможет проверить вашу компанию только после отправки заявки.',
    'Notre administrateur ne pourra examiner votre entreprise qu’après son envoi.',
    'आपके भेजने के बाद ही हमारे व्यवस्थापक आपकी कंपनी की समीक्षा कर सकेंगे।',
  ],
  'Too many sign-in attempts. Please wait a few minutes and try again.': [
    'Demasiados intentos de acceso. Espere unos minutos y vuelva a intentarlo.',
    'محاولات دخول كثيرة جدًا. يُرجى الانتظار بضع دقائق ثم المحاولة مجددًا.',
    'Слишком много попыток входа. Подождите несколько минут и попробуйте снова.',
    'Trop de tentatives de connexion. Patientez quelques minutes puis réessayez.',
    'साइन इन के बहुत अधिक प्रयास। कृपया कुछ मिनट प्रतीक्षा करके फिर से प्रयास करें।',
  ],
}

const pick = (index) => Object.fromEntries(Object.entries(TEXTS).map(([key, values]) => [key, values[index]]))
export const registerPopupEs = pick(0)
export const registerPopupAr = pick(1)
export const registerPopupRu = pick(2)
export const registerPopupFr = pick(3)
export const registerPopupHi = pick(4)
