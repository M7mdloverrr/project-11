'use strict';
(function () {
  const KEY = 'tournav.lang';
  let L = localStorage.getItem(KEY) || (navigator.language || '').slice(0, 2).toLowerCase();
  if (!['en', 'de', 'ar'].includes(L)) L = 'en';
  document.documentElement.lang = L;
  document.documentElement.dir = L === 'ar' ? 'rtl' : 'ltr';
  window.LANG = L;
  window.setLang = l => { localStorage.setItem(KEY, l); location.reload(); };

  // [English, Deutsch, العربية]
  const E = [
    // index.html
    ['Tours', 'Touren', 'الجولات'], ['History', 'Verlauf', 'السجل'], ['Menu', 'Menü', 'القائمة'],
    ['+ New tour', '+ Neue Tour', '+ جولة جديدة'], ['Import (file / PDF)', 'Importieren (Datei / PDF)', 'استيراد (ملف / PDF)'],
    ['No tours yet.', 'Noch keine Touren.', 'لا توجد جولات بعد.'],
    ['Create a tour or import a .smarttour / PDF file.', 'Erstelle eine Tour oder importiere eine .smarttour- / PDF-Datei.', 'أنشئ جولة أو استورد ملف ‎.smarttour‎ أو PDF.'],
    ['Load Tour 2 Rendsburg (45 stops)', 'Tour 2 Rendsburg laden (45 Stopps)', 'تحميل جولة 2 رندسبورغ (45 محطة)'],
    ['Ask your admin to add tours on this phone.', 'Bitte deinen Admin, Touren hinzuzufügen.', 'اطلب من المسؤول إضافة الجولات.'],
    ['Back', 'Zurück', 'رجوع'], ['Tour menu', 'Tour-Menü', 'قائمة الجولة'],
    ['New day', 'Neuer Tag', 'يوم جديد'], ['Continue', 'Weiter', 'متابعة'],
    ['+ Stop', '+ Stopp', '+ محطة'], ['Paste', 'Einfügen', 'لصق'], ['Import', 'Importieren', 'استيراد'],
    ['Map', 'Karte', 'خريطة'], ['Satellite', 'Satellit', 'قمر صناعي'],
    ['No stops yet.', 'Noch keine Stopps.', 'لا توجد محطات بعد.'],
    ['Tap + Stop, Paste or Import.', 'Tippe auf <b>+ Stopp</b>, <b>Einfügen</b> oder <b>Importieren</b>.', 'اضغط <b>+ محطة</b> أو <b>لصق</b> أو <b>استيراد</b>.'],
    ['Sort: nearest first', 'Sortieren: nächste zuerst', 'ترتيب: الأقرب أولاً'], ['Start tour', 'Tour starten', 'ابدأ الجولة'],
    ['Workers', 'Mitarbeiter', 'العمال'], ['+ Add worker', '+ Mitarbeiter hinzufügen', '+ إضافة عامل'],
    ['Accounts are shared with all phones. Passwords are never stored in readable form.', 'Konten gelten auf allen Handys. Passwörter werden nie lesbar gespeichert.', 'الحسابات مشتركة على كل الهواتف. لا تُحفظ كلمات المرور بشكل مقروء أبداً.'],
    ['History & photos', 'Verlauf & Fotos', 'السجل والصور'],
    ['Search address, tour, worker…', 'Adresse, Tour, Mitarbeiter suchen…', 'ابحث عن عنوان، جولة، عامل…'],
    ['From', 'Von', 'من'], ['To', 'Bis', 'إلى'], ['Only with photos', 'Nur mit Fotos', 'مع صور فقط'],
    ['Date', 'Datum', 'التاريخ'], ['Stop', 'Stopp', 'المحطة'], ['Worker', 'Mitarbeiter', 'العامل'], ['Photos', 'Fotos', 'الصور'],
    ['Nothing found.', 'Nichts gefunden.', 'لم يتم العثور على شيء.'], ['Nothing found', 'Nichts gefunden', 'لم يتم العثور على شيء'],
    ['Getting your location…', 'Standort wird ermittelt…', 'جارٍ تحديد موقعك…'],
    ['➤ Recenter', '➤ Zentrieren', '➤ توسيط'],
    ['End', 'Beenden', 'إنهاء'], ['Skip', 'Überspringen', 'تخطي'], ['Photo', 'Foto', 'صورة'], ["I'm here", 'Bin da', 'وصلت'],
    ['All stops', 'Alle Stopps', 'كل المحطات'], ['– tap one to go there now', '– antippen, um sofort hinzufahren', '– اضغط على محطة للذهاب إليها الآن'],
    ['✓ Arrived', '✓ Angekommen', '✓ وصلت'], ['Take photo', 'Foto machen', 'التقط صورة'],
    ['Next stop ▶', 'Nächster Stopp ▶', 'المحطة التالية ◀'], ['Finish tour ✓', 'Tour beenden ✓', 'إنهاء الجولة ✓'], ['Back to map', 'Zurück zur Karte', 'العودة للخريطة'],
    ['Tap the map to place the stop', 'Tippe auf die Karte, um den Stopp zu setzen', 'اضغط على الخريطة لتحديد المحطة'],
    ['Cancel', 'Abbrechen', 'إلغاء'], ['Save', 'Speichern', 'حفظ'], ['Delete', 'Löschen', 'حذف'],
    ['Share / Save', 'Teilen / Speichern', 'مشاركة / حفظ'], ['Close', 'Schließen', 'إغلاق'], ['Working…', 'Bitte warten…', 'جارٍ العمل…'],
    // login / users
    ['Welcome! Create the admin account. The admin can add workers, tours and stops. Everything is saved only on this phone.', 'Willkommen! Erstelle das <b>Admin</b>-Konto. Der Admin kann Mitarbeiter, Touren und Stopps anlegen. Alles wird nur auf diesem Handy gespeichert.', 'مرحباً! أنشئ حساب <b>المسؤول</b>. يستطيع المسؤول إضافة العمال والجولات والمحطات. كل شيء يُحفظ على هذا الهاتف فقط.'],
    ['Admin name', 'Admin-Name', 'اسم المسؤول'], ['Password', 'Passwort', 'كلمة المرور'], ['Repeat password', 'Passwort wiederholen', 'أعد كلمة المرور'],
    ['Create admin', 'Admin erstellen', 'إنشاء المسؤول'],
    ['Write the password down. It cannot be recovered without a server.', 'Schreib dir das Passwort auf. Es kann nicht wiederhergestellt werden.', 'اكتب كلمة المرور عندك. لا يمكن استرجاعها.'],
    ['Enter a name', 'Bitte einen Namen eingeben', 'أدخل اسماً'], ['Password: at least 4 characters', 'Passwort: mindestens 4 Zeichen', 'كلمة المرور: 4 أحرف على الأقل'],
    ['Password: at least 8 characters', 'Passwort: mindestens 8 Zeichen', 'كلمة المرور: 8 أحرف على الأقل'],
    ['Passwords do not match', 'Passwörter stimmen nicht überein', 'كلمتا المرور غير متطابقتين'],
    ['Who are you?', 'Wer bist du?', 'من أنت؟'], ['Name', 'Name', 'الاسم'], ['Log in', 'Anmelden', 'تسجيل الدخول'],
    ['Tap your name first', 'Tippe zuerst auf deinen Namen', 'اضغط على اسمك أولاً'], ['Wrong password', 'Falsches Passwort', 'كلمة المرور خاطئة'],
    ['Admin', 'Admin', 'المسؤول'], ['· you', '· du', '· أنت'], ['Edit', 'Bearbeiten', 'تعديل'], ['Add worker', 'Mitarbeiter hinzufügen', 'إضافة عامل'],
    ['Role', 'Rolle', 'الدور'], ['Worker (navigate, photos)', 'Mitarbeiter (navigieren, Fotos)', 'عامل (ملاحة، صور)'], ['Admin (can edit everything)', 'Admin (darf alles bearbeiten)', 'مسؤول (يستطيع تعديل كل شيء)'],
    ['New password (leave empty to keep)', 'Neues Passwort (leer lassen = behalten)', 'كلمة مرور جديدة (اتركها فارغة للإبقاء)'],
    ['This name already exists', 'Diesen Namen gibt es schon', 'هذا الاسم موجود مسبقاً'], ['Keep at least one admin', 'Mindestens ein Admin muss bleiben', 'يجب أن يبقى مسؤول واحد على الأقل'],
    ['Change password', 'Passwort ändern', 'تغيير كلمة المرور'], ['Current password', 'Aktuelles Passwort', 'كلمة المرور الحالية'], ['New password', 'Neues Passwort', 'كلمة المرور الجديدة'],
    ['At least 4 characters', 'Mindestens 4 Zeichen', '4 أحرف على الأقل'], ['At least 8 characters', 'Mindestens 8 Zeichen', '8 أحرف على الأقل'], ['Password changed', 'Passwort geändert', 'تم تغيير كلمة المرور'],
    ['Delete {0}?', '{0} löschen?', 'حذف {0}؟'],
    ['Logged in as {0} (admin)', 'Angemeldet als {0} (Admin)', 'مسجل الدخول باسم {0} (مسؤول)'], ['Logged in as {0}', 'Angemeldet als {0}', 'مسجل الدخول باسم {0}'],
    ['{0} (admin)', '{0} (Admin)', '{0} (مسؤول)'],
    // tours
    ['New tour', 'Neue Tour', 'جولة جديدة'], ['My tour', 'Meine Tour', 'جولتي'], ['Open', 'Öffnen', 'فتح'], ['Rename', 'Umbenennen', 'إعادة تسمية'], ['Duplicate', 'Duplizieren', 'نسخ'],
    ['Tour duplicated', 'Tour dupliziert', 'تم نسخ الجولة'], ['Tour info / instructions', 'Tour-Infos / Anweisungen', 'معلومات / تعليمات الجولة'],
    ["Reset today's progress", 'Heutigen Fortschritt zurücksetzen', 'إعادة تعيين تقدم اليوم'],
    ['Mark all stops of this tour as not done?', 'Alle Stopps dieser Tour als nicht erledigt markieren?', 'تعليم كل محطات هذه الجولة كغير منجزة؟'],
    ['Export / share tour file', 'Tour-Datei exportieren / teilen', 'تصدير / مشاركة ملف الجولة'], ['Delete tour', 'Tour löschen', 'حذف الجولة'],
    ['Delete the tour "{0}"? Photos and history stay saved.', 'Tour „{0}“ löschen? Fotos und Verlauf bleiben gespeichert.', 'حذف الجولة "{0}"؟ تبقى الصور والسجل محفوظة.'],
    ['Rename tour', 'Tour umbenennen', 'إعادة تسمية الجولة'], ['Tour info', 'Tour-Infos', 'معلومات الجولة'], ['Create', 'Erstellen', 'إنشاء'],
    ['Workers & passwords', 'Mitarbeiter & Passwörter', 'العمال وكلمات المرور'], ['Settings', 'Einstellungen', 'الإعدادات'],
    ['Change my password', 'Mein Passwort ändern', 'تغيير كلمة مروري'], ['Backup all tours (file)', 'Alle Touren sichern (Datei)', 'نسخ احتياطي لكل الجولات (ملف)'],
    ['Install on iPhone / help', 'Auf iPhone installieren / Hilfe', 'التثبيت على iPhone / مساعدة'], ['Log out', 'Abmelden', 'تسجيل الخروج'],
    ['Language', 'Sprache', 'اللغة'],
    ['{0} stops', '{0} Stopps', '{0} محطة'], ['{0} active today', '{0} heute aktiv', '{0} نشطة اليوم'], ['{0} done today', '{0} heute erledigt', '{0} منجزة اليوم'],
    ['{0} to go today', '{0} heute offen', '{0} متبقية اليوم'], ['{0} not today', '{0} nicht heute', '{0} ليست اليوم'], ['{0} to go', '{0} offen', '{0} متبقية'],
    ['approx. {0} driving', 'ca. {0} Fahrzeit', 'حوالي {0} قيادة'],
    ['Saved progress from {0}', 'Gespeicherter Fortschritt vom {0}', 'تقدم محفوظ من {0}'],
    ['Next: stop {0} – {1}', 'Als Nächstes: Stopp {0} – {1}', 'التالي: محطة {0} – {1}'], ['{0} stops done', '{0} Stopps erledigt', '{0} محطات منجزة'],
    ['Start from first open stop', 'Ab erstem offenen Stopp starten', 'ابدأ من أول محطة مفتوحة'],
    ['Start a new day? All stops become "not done" again (history is kept).', 'Neuen Tag starten? Alle Stopps werden wieder „nicht erledigt“ (Verlauf bleibt).', 'بدء يوم جديد؟ تعود كل المحطات "غير منجزة" (يبقى السجل).'],
    ['Start a new day? Yesterday\'s "done" marks are cleared (history is kept).', 'Neuen Tag starten? Die „erledigt“-Markierungen von gestern werden gelöscht (Verlauf bleibt).', 'بدء يوم جديد؟ تُمسح علامات "منجز" من الأمس (يبقى السجل).'],
    // geocode / sort
    ['Coordinates', 'Koordinaten', 'إحداثيات'], ['Finding addresses… {0} / {1}', 'Adressen werden gesucht… {0} / {1}', 'جارٍ البحث عن العناوين… {0} / {1}'],
    ['{0} address(es) not found. Open the stop → Set on map.', '{0} Adresse(n) nicht gefunden. Stopp öffnen → Auf Karte setzen.', 'لم يتم العثور على {0} عنوان. افتح المحطة ← حدد على الخريطة.'],
    ['Ok', 'OK', 'حسناً'], ['OK', 'OK', 'حسناً'],
    ['Need at least 2 open stops with a location.', 'Mindestens 2 offene Stopps mit Standort nötig.', 'يلزم محطتان مفتوحتان على الأقل مع موقع.'],
    ['Calculating driving times between {0} stops…', 'Fahrzeiten zwischen {0} Stopps werden berechnet…', 'جارٍ حساب أوقات القيادة بين {0} محطة…'],
    ['Sorted {0} stops: nearest first from your location.', '{0} Stopps sortiert: nächste zuerst ab deinem Standort.', 'تم ترتيب {0} محطة: الأقرب أولاً من موقعك.'],
    ['Sort {0}/3: {1}', 'Sortierung {0}/3: {1}', 'الترتيب {0}/3: {1}'], ['Straight line', 'Luftlinie', 'خط مستقيم'], ['Streets', 'Straßen', 'الشوارع'], ['Smart', 'Smart', 'ذكي'],
    ['approx. {0} min driving', 'ca. {0} Min. Fahrt', 'حوالي {0} د قيادة'], ['Tap Sort again for the next method.', 'Nochmal Sortieren tippen für die nächste Methode.', 'اضغط ترتيب مرة أخرى للطريقة التالية.'],
    ['Sorted {0} stops: nearest first.', '{0} Stopps sortiert: nächste zuerst.', 'تم ترتيب {0} محطة: الأقرب أولاً.'],
    // stop states
    ['Done', 'Erledigt', 'منجز'], ['Skipped', 'Übersprungen', 'متخطى'], ['Not today', 'Nicht heute', 'ليس اليوم'],
    ['Location not found – tap to set on map', 'Standort nicht gefunden – antippen, um ihn auf der Karte zu setzen', 'الموقع غير موجود – اضغط لتحديده على الخريطة'],
    ['Location will be looked up', 'Standort wird gesucht', 'سيتم البحث عن الموقع'],
    ['Not planned for today', 'Heute nicht geplant', 'غير مخطط لليوم'], ['Now driving here', 'Jetzt unterwegs hierher', 'الطريق إلى هنا الآن'],
    ['Tap to go here now', 'Antippen, um sofort hinzufahren', 'اضغط للذهاب إلى هنا الآن'], ['No location', 'Kein Standort', 'لا يوجد موقع'],
    // schedule
    ['every year', 'jedes Jahr', 'كل سنة'], ['{0} every year', '{0} jedes Jahr', '{0} كل سنة'], ['Only {0}', 'Nur am {0}', 'فقط في {0}'],
    ['At {0}', 'Um {0}', 'في الساعة {0}'], ['Not before {0}', 'Nicht vor {0}', 'ليس قبل {0}'], ['Ready by {0}', 'Fertig bis {0}', 'جاهز قبل {0}'],
    ['Too early – not before {0}', 'Zu früh – nicht vor {0}', 'مبكر جداً – ليس قبل {0}'], ['Late – should be ready by {0}', 'Spät – sollte bis {0} fertig sein', 'متأخر – كان يجب أن يكون جاهزاً قبل {0}'],
    ['Sun', 'So', 'أحد'], ['Mon', 'Mo', 'إثنين'], ['Tue', 'Di', 'ثلاثاء'], ['Wed', 'Mi', 'أربعاء'], ['Thu', 'Do', 'خميس'], ['Fri', 'Fr', 'جمعة'], ['Sat', 'Sa', 'سبت'],
    ['When is this stop active?', 'Wann ist dieser Stopp aktiv?', 'متى تكون هذه المحطة نشطة؟'], ['Every day', 'Jeden Tag', 'كل يوم'],
    ['Only on one date', 'Nur an einem Datum', 'في تاريخ واحد فقط'], ['From date to date', 'Von Datum bis Datum', 'من تاريخ إلى تاريخ'],
    ['Every year from … to …', 'Jedes Jahr von … bis …', 'كل سنة من … إلى …'], ['Weekdays', 'Wochentage', 'أيام الأسبوع'],
    ['Not before (time)', 'Nicht vor (Uhrzeit)', 'ليس قبل (الوقت)'], ['Ready by (time)', 'Fertig bis (Uhrzeit)', 'جاهز قبل (الوقت)'],
    ['Choose the date', 'Bitte Datum wählen', 'اختر التاريخ'], ['Choose the dates', 'Bitte Daten wählen', 'اختر التواريخ'], ['Choose at least one weekday', 'Mindestens einen Wochentag wählen', 'اختر يوماً واحداً على الأقل'],
    // stop page
    ['Stop {0} of {1}', 'Stopp {0} von {1}', 'محطة {0} من {1}'], ['Navigate here now', 'Jetzt hierher navigieren', 'انطلق إلى هنا الآن'],
    ['📷 Add photo', '📷 Foto hinzufügen', '📷 إضافة صورة'], ['Mark as not done', 'Als nicht erledigt markieren', 'تعليم كغير منجز'], ['Mark as done', 'Als erledigt markieren', 'تعليم كمنجز'],
    ['Address', 'Adresse', 'العنوان'], ['Location: {0}', 'Standort: {0}', 'الموقع: {0}'], ['Location not found', 'Standort nicht gefunden', 'الموقع غير موجود'],
    ['No location yet', 'Noch kein Standort', 'لا يوجد موقع بعد'], ['Set on map', 'Auf Karte setzen', 'حدد على الخريطة'], ['Look up address', 'Adresse suchen', 'ابحث عن العنوان'],
    ['Note', 'Notiz', 'ملاحظة'], ['Date & time', 'Datum & Uhrzeit', 'التاريخ والوقت'], ['Save changes', 'Änderungen speichern', 'حفظ التغييرات'],
    ['Move to position…', 'An Position verschieben…', 'نقل إلى موضع…'], ['Delete stop', 'Stopp löschen', 'حذف المحطة'], ['No photos yet.', 'Noch keine Fotos.', 'لا توجد صور بعد.'],
    ['Loading…', 'Lädt…', 'جارٍ التحميل…'], ['This stop has no location yet', 'Dieser Stopp hat noch keinen Standort', 'هذه المحطة ليس لها موقع بعد'],
    ['This stop has no location', 'Dieser Stopp hat keinen Standort', 'هذه المحطة ليس لها موقع'],
    ['Looking up…', 'Suche…', 'جارٍ البحث…'], ['Not found. Use "Set on map".', 'Nicht gefunden. Nutze „Auf Karte setzen“.', 'غير موجود. استخدم "حدد على الخريطة".'],
    ['Enter an address', 'Bitte Adresse eingeben', 'أدخل عنواناً'], ['Saved', 'Gespeichert', 'تم الحفظ'], ['Delete this stop?', 'Diesen Stopp löschen?', 'حذف هذه المحطة؟'],
    ['Move to position (1 – {0}):', 'An Position verschieben (1 – {0}):', 'نقل إلى الموضع (1 – {0}):'],
    ['No visits yet.', 'Noch keine Besuche.', 'لا توجد زيارات بعد.'], ['Could not read history.', 'Verlauf konnte nicht gelesen werden.', 'تعذرت قراءة السجل.'], ['Could not read history', 'Verlauf konnte nicht gelesen werden', 'تعذرت قراءة السجل'],
    ['Add stop', 'Stopp hinzufügen', 'إضافة محطة'], ['Add', 'Hinzufügen', 'إضافة'],
    ['You can set date/time, photos and the exact location on the stop page afterwards.', 'Datum/Uhrzeit, Fotos und den genauen Standort kannst du danach auf der Stopp-Seite einstellen.', 'يمكنك لاحقاً ضبط التاريخ/الوقت والصور والموقع الدقيق في صفحة المحطة.'],
    // settings / help
    ['Travel mode', 'Verkehrsmittel', 'وسيلة التنقل'], ['Car', 'Auto', 'سيارة'], ['Bicycle', 'Fahrrad', 'دراجة'], ['Walking', 'Zu Fuß', 'مشياً'],
    ['"Arrived" when closer than (metres)', '„Angekommen“, wenn näher als (Meter)', '"وصلت" عند الاقتراب أكثر من (متر)'], ['Help', 'Hilfe', 'مساعدة'],
    ['iPhone: open this page in Safari, tap the Share button, then Add to Home Screen. Start it from the home-screen icon.', '<b>iPhone:</b> Öffne diese Seite in <b>Safari</b>, tippe auf Teilen und dann auf <b>Zum Home-Bildschirm</b>. Starte die App dann über das Symbol.', '<b>iPhone:</b> افتح هذه الصفحة في <b>Safari</b>، اضغط زر المشاركة ثم <b>إضافة إلى الشاشة الرئيسية</b>. شغّل التطبيق من الأيقونة.'],
    ['Data: tours, workers, photos and history are shared with all phones through your private GitHub storage. Without internet the app keeps working and syncs later.', '<b>Daten:</b> Touren, Mitarbeiter, Fotos und Verlauf werden über deinen privaten GitHub-Speicher mit allen Handys geteilt. Ohne Internet funktioniert die App weiter und synchronisiert später.', '<b>البيانات:</b> الجولات والعمال والصور والسجل مشتركة مع كل الهواتف عبر مساحة GitHub الخاصة بك. بدون إنترنت يعمل التطبيق ويزامن لاحقاً.'],
    ['Navigation: swipe the bottom panel up to see all stops. Tap a stop to drive there now.', '<b>Navigation:</b> Wische das untere Feld nach oben, um alle Stopps zu sehen. Tippe auf einen Stopp, um sofort hinzufahren.', '<b>الملاحة:</b> اسحب اللوحة السفلية للأعلى لرؤية كل المحطات. اضغط على محطة للذهاب إليها الآن.'],
    ['Tap the map where this stop is:', 'Tippe auf die Karte, wo dieser Stopp ist:', 'اضغط على الخريطة حيث توجد هذه المحطة:'],
    ['Location set. Tap Save.', 'Standort gesetzt. Tippe auf Speichern.', 'تم تحديد الموقع. اضغط حفظ.'], ['Tap the map first', 'Tippe zuerst auf die Karte', 'اضغط على الخريطة أولاً'],
    ['Location permission denied. Allow location for this app in Settings.', 'Standortzugriff verweigert. Erlaube den Standort für diese App in den Einstellungen.', 'تم رفض إذن الموقع. اسمح بالموقع لهذا التطبيق من الإعدادات.'],
    // navigation
    ['Add stops first', 'Zuerst Stopps hinzufügen', 'أضف محطات أولاً'],
    ['Open stops have no location. Open them and use "Set on map".', 'Offene Stopps haben keinen Standort. Öffne sie und nutze „Auf Karte setzen“.', 'المحطات المفتوحة بلا موقع. افتحها واستخدم "حدد على الخريطة".'],
    ['No open stops for today.', 'Heute keine offenen Stopps.', 'لا توجد محطات مفتوحة اليوم.'],
    ['Stop {0} is already done. Go there anyway?', 'Stopp {0} ist schon erledigt. Trotzdem hinfahren?', 'المحطة {0} منجزة مسبقاً. الذهاب إليها رغم ذلك؟'],
    ['Stop {0} is skipped. Go there anyway?', 'Stopp {0} wurde übersprungen. Trotzdem hinfahren?', 'المحطة {0} متخطاة. الذهاب إليها رغم ذلك؟'],
    ['Stop {0} is not planned for today. Go there anyway?', 'Stopp {0} ist heute nicht geplant. Trotzdem hinfahren?', 'المحطة {0} غير مخططة لليوم. الذهاب إليها رغم ذلك؟'],
    ['Navigating to stop {0}', 'Navigation zu Stopp {0}', 'جارٍ التوجه إلى المحطة {0}'],
    ['No route found (check internet). Retrying…', 'Keine Route gefunden (Internet prüfen). Neuer Versuch…', 'لم يتم العثور على طريق (تحقق من الإنترنت). إعادة المحاولة…'],
    ['Rerouting…', 'Neue Route…', 'إعادة حساب الطريق…'], ['Then', 'Dann', 'ثم'], ['arrive {0}', 'Ankunft {0}', 'الوصول {0}'],
    ['({0} today)', '({0} heute)', '({0} اليوم)'], ['Tour finished', 'Tour beendet', 'انتهت الجولة'],
    ['All stops for today are done. Well done!', 'Alle Stopps für heute sind erledigt. Gut gemacht!', 'كل محطات اليوم منجزة. أحسنت!'],
    ['Skip this stop?', 'Diesen Stopp überspringen?', 'تخطي هذه المحطة؟'], ['Stop navigation? Your progress is saved.', 'Navigation beenden? Dein Fortschritt ist gespeichert.', 'إيقاف الملاحة؟ تقدمك محفوظ.'],
    ['{0} h {1} min', '{0} Std. {1} Min.', '{0} س {1} د'], ['{0} min', '{0} Min.', '{0} د'],
    // turn instructions
    ['Make a U-turn', 'Wenden', 'استدر للخلف'], ['Turn sharp right', 'Scharf rechts abbiegen', 'انعطف بحدة يميناً'], ['Turn right', 'Rechts abbiegen', 'انعطف يميناً'],
    ['Bear right', 'Leicht rechts halten', 'انعطف قليلاً يميناً'], ['Go straight', 'Geradeaus fahren', 'تابع مباشرة'], ['Bear left', 'Leicht links halten', 'انعطف قليلاً يساراً'],
    ['Turn left', 'Links abbiegen', 'انعطف يساراً'], ['Turn sharp left', 'Scharf links abbiegen', 'انعطف بحدة يساراً'],
    ['Arrive at the stop', 'Ziel erreicht', 'الوصول إلى المحطة'], ['Arrive at the stop (on the left)', 'Ziel erreicht (links)', 'الوصول إلى المحطة (على اليسار)'], ['Arrive at the stop (on the right)', 'Ziel erreicht (rechts)', 'الوصول إلى المحطة (على اليمين)'],
    ['Enter the roundabout', 'In den Kreisverkehr einfahren', 'ادخل الدوار'], ['Exit the roundabout', 'Kreisverkehr verlassen', 'اخرج من الدوار'],
    ['At the roundabout, take the {0} exit', 'Im Kreisverkehr die {0} Ausfahrt nehmen', 'في الدوار، اسلك المخرج {0}'],
    ['Merge', 'Einfädeln', 'اندمج'], ['Merge left', 'Links einfädeln', 'اندمج يساراً'], ['Merge right', 'Rechts einfädeln', 'اندمج يميناً'],
    ['Take the ramp', 'Auffahrt nehmen', 'اسلك المنحدر'], ['Take the ramp on the left', 'Auffahrt links nehmen', 'اسلك المنحدر على اليسار'], ['Take the ramp on the right', 'Auffahrt rechts nehmen', 'اسلك المنحدر على اليمين'],
    ['Take the exit', 'Ausfahrt nehmen', 'اسلك المخرج'], ['Take the exit towards {0}', 'Ausfahrt Richtung {0} nehmen', 'اسلك المخرج باتجاه {0}'],
    ['Keep left at the fork', 'An der Gabelung links halten', 'الزم اليسار عند التفرع'], ['Keep right at the fork', 'An der Gabelung rechts halten', 'الزم اليمين عند التفرع'],
    ['{0} at the end of the road', '{0} am Ende der Straße', '{0} في نهاية الطريق'], ['Head {0}', 'Richtung {0} fahren', 'اتجه {0}'], ['Head {0} on {1}', 'Auf {1} Richtung {0} fahren', 'اتجه {0} على {1}'],
    ['{0} onto {1}', '{0} auf {1}', '{0} إلى {1}'],
    ['north', 'Norden', 'شمالاً'], ['north-east', 'Nordosten', 'شمال شرق'], ['east', 'Osten', 'شرقاً'], ['south-east', 'Südosten', 'جنوب شرق'],
    ['south', 'Süden', 'جنوباً'], ['south-west', 'Südwesten', 'جنوب غرب'], ['west', 'Westen', 'غرباً'], ['north-west', 'Nordwesten', 'شمال غرب'],
    ['1st', '1.', 'الأول'], ['2nd', '2.', 'الثاني'], ['3rd', '3.', 'الثالث'], ['4th', '4.', 'الرابع'], ['5th', '5.', 'الخامس'], ['6th', '6.', 'السادس'], ['7th', '7.', 'السابع'], ['8th', '8.', 'الثامن'],
    // photos
    ['Not an image', 'Kein Bild', 'ليست صورة'], ['Saving photo', 'Foto wird gespeichert', 'جارٍ حفظ الصورة'], ['Could not save a photo: {0}', 'Foto konnte nicht gespeichert werden: {0}', 'تعذر حفظ صورة: {0}'],
    ['Delete this photo?', 'Dieses Foto löschen?', 'حذف هذه الصورة؟'], ['Storage full – could not save!', 'Speicher voll – konnte nicht speichern!', 'الذاكرة ممتلئة – تعذر الحفظ!'],
    // import
    ['From tour file', 'Aus Tour-Datei', 'من ملف الجولة'], ['Imported tour', 'Importierte Tour', 'جولة مستوردة'],
    ['A tour named "{0}" already exists.\n\nOK = replace it\nCancel = keep both', 'Es gibt schon eine Tour „{0}“.\n\nOK = ersetzen\nAbbrechen = beide behalten', 'توجد جولة باسم "{0}" مسبقاً.\n\nموافق = استبدالها\nإلغاء = الاحتفاظ بالاثنتين'],
    ['Added {0} stops to "{1}" ({2} not active today)', '{0} Stopps zu „{1}“ hinzugefügt ({2} heute nicht aktiv)', 'تمت إضافة {0} محطة إلى "{1}" ({2} غير نشطة اليوم)'],
    ['Added {0} stops to "{1}"', '{0} Stopps zu „{1}“ hinzugefügt', 'تمت إضافة {0} محطة إلى "{1}"'],
    ['No stops in this file', 'Keine Stopps in dieser Datei', 'لا توجد محطات في هذا الملف'], ['{0} tours imported', '{0} Touren importiert', 'تم استيراد {0} جولات'],
    ['Check stops ({0})', 'Stopps prüfen ({0})', 'تحقق من المحطات ({0})'], ['These stops will be added to', 'Diese Stopps werden hinzugefügt zu', 'ستضاف هذه المحطات إلى'],
    ['Tour name', 'Tour-Name', 'اسم الجولة'], ['Stops – one per line: address | note', 'Stopps – einer pro Zeile: Adresse | Notiz', 'المحطات – واحدة في كل سطر: العنوان | ملاحظة'],
    ['Add city to addresses without postcode (optional)', 'Ort zu Adressen ohne PLZ hinzufügen (optional)', 'أضف المدينة للعناوين بدون رمز بريدي (اختياري)'],
    ["Read from {0}. Fix anything that is wrong, delete lines you don't need. Locations are looked up after saving.", 'Gelesen aus {0}. Korrigiere Fehler und lösche unnötige Zeilen. Die Standorte werden nach dem Speichern gesucht.', 'تمت القراءة من {0}. صحح الأخطاء واحذف الأسطر غير المطلوبة. يتم البحث عن المواقع بعد الحفظ.'],
    ['file', 'Datei', 'ملف'], ['pasted text', 'eingefügtem Text', 'نص ملصق'],
    ['photo (check carefully – text recognition can make mistakes)', 'Foto (genau prüfen – die Texterkennung kann Fehler machen)', 'صورة (تحقق جيداً – قد يخطئ التعرف على النص)'],
    ['Save stops', 'Stopps speichern', 'حفظ المحطات'], ['No stops', 'Keine Stopps', 'لا توجد محطات'], ['Reading PDF page {0} / {1}…', 'PDF-Seite {0} / {1} wird gelesen…', 'جارٍ قراءة صفحة PDF ‏{0} / {1}…'],
    ['This sheet is empty', 'Diese Tabelle ist leer', 'هذه الورقة فارغة'], ['Address / street', 'Adresse / Straße', 'العنوان / الشارع'], ['House number', 'Hausnummer', 'رقم المنزل'],
    ['Postcode', 'PLZ', 'الرمز البريدي'], ['City', 'Ort', 'المدينة'], ['Note 2', 'Notiz 2', 'ملاحظة 2'], ['Excel columns', 'Excel-Spalten', 'أعمدة Excel'],
    ['{0} rows found. Choose which column holds what.', '{0} Zeilen gefunden. Wähle, welche Spalte was enthält.', 'تم العثور على {0} صف. اختر ماذا يحتوي كل عمود.'],
    ['First row is a header', 'Erste Zeile ist Überschrift', 'الصف الأول عنوان'], ['Next', 'Weiter', 'التالي'], ['Choose the address column', 'Wähle die Adress-Spalte', 'اختر عمود العنوان'],
    ['Choose sheet', 'Tabellenblatt wählen', 'اختر الورقة'], ['— none —', '— keine —', '— لا شيء —'],
    ['Loading text recognition… (first time needs internet)', 'Texterkennung wird geladen… (beim ersten Mal Internet nötig)', 'جارٍ تحميل التعرف على النص… (يلزم الإنترنت أول مرة)'],
    ['Reading text… {0}', 'Text wird gelesen… {0}', 'جارٍ قراءة النص… {0}'], ['Reading photo {0} / {1}…', 'Foto {0} / {1} wird gelesen…', 'جارٍ قراءة الصورة {0} / {1}…'],
    ['No text found in the photo', 'Kein Text im Foto gefunden', 'لم يتم العثور على نص في الصورة'], ['Tour from photo {0}', 'Tour aus Foto {0}', 'جولة من صورة {0}'],
    ['Text recognition failed: {0}', 'Texterkennung fehlgeschlagen: {0}', 'فشل التعرف على النص: {0}'], ['Only the admin can import tours', 'Nur der Admin kann Touren importieren', 'المسؤول فقط يستطيع استيراد الجولات'],
    ['Reading PDF…', 'PDF wird gelesen…', 'جارٍ قراءة PDF…'],
    ['No text found in this PDF (is it a scan? Use "Photo of a list").', 'Kein Text in diesem PDF (ist es ein Scan? Nutze „Foto einer Liste“).', 'لا يوجد نص في ملف PDF هذا (هل هو مسح ضوئي؟ استخدم "صورة لقائمة").'],
    ['Unknown file format', 'Unbekanntes Dateiformat', 'صيغة ملف غير معروفة'], ['No stops found', 'Keine Stopps gefunden', 'لم يتم العثور على محطات'],
    ['Could not read file: {0}', 'Datei konnte nicht gelesen werden: {0}', 'تعذرت قراءة الملف: {0}'],
    ['Add stops from…', 'Stopps hinzufügen aus…', 'إضافة محطات من…'], ['Import tour from…', 'Tour importieren aus…', 'استيراد جولة من…'],
    ['File: PDF, Excel, CSV or tour file', 'Datei: PDF, Excel, CSV oder Tour-Datei', 'ملف: PDF أو Excel أو CSV أو ملف جولة'],
    ['Photo of a printed list (text recognition)', 'Foto einer gedruckten Liste (Texterkennung)', 'صورة لقائمة مطبوعة (تعرف على النص)'], ['Paste text', 'Text einfügen', 'لصق نص'], ['Paste list', 'Liste einfügen', 'لصق قائمة'],
    ['One stop per line. Put the note after a | sign. You can also paste text copied from a PDF or e-mail.', 'Ein Stopp pro Zeile. Die Notiz kommt nach einem <b>|</b>-Zeichen. Du kannst auch Text aus einem PDF oder einer E-Mail einfügen.', 'محطة واحدة في كل سطر. ضع الملاحظة بعد علامة <b>|</b>. يمكنك أيضاً لصق نص منسوخ من PDF أو بريد إلكتروني.'],
    ['Internet is needed for the first login.', 'Für die erste Anmeldung wird Internet benötigt.', 'يلزم الإنترنت لأول تسجيل دخول.'], ['Try again', 'Nochmal versuchen', 'حاول مرة أخرى'],
    ['Checking password…', 'Passwort wird geprüft…', 'جارٍ التحقق من كلمة المرور…'], ['Saving…', 'Speichern…', 'جارٍ الحفظ…'],
    ['No internet – could not save. Try again.', 'Kein Internet – nicht gespeichert. Bitte nochmal versuchen.', 'لا يوجد إنترنت – لم يتم الحفظ. حاول مرة أخرى.'],
    ['Syncing…', 'Synchronisiere…', 'جارٍ المزامنة…'], ['Offline – changes will sync later', 'Offline – Änderungen werden später synchronisiert', 'غير متصل – ستتم مزامنة التغييرات لاحقاً'],
    ['Synced {0}', 'Synchronisiert {0}', 'تمت المزامنة {0}'], ['Sync error: {0}', 'Sync-Fehler: {0}', 'خطأ في المزامنة: {0}'],
    ['{0} photos saved', '{0} Fotos gespeichert', 'تم حفظ {0} صور'], ['{0} photo saved', '{0} Foto gespeichert', 'تم حفظ {0} صورة'],
    ['Saving photo {0} / {1}…', 'Foto {0} / {1} wird gespeichert…', 'جارٍ حفظ الصورة {0} / {1}…'],
    ['At the roundabout, take the {0} exit onto {1}', 'Im Kreisverkehr die {0} Ausfahrt auf {1} nehmen', 'في الدوار، اسلك المخرج {0} إلى {1}'],
    ['Only the admin can edit tours', 'Nur der Admin kann Touren bearbeiten', 'فقط المدير يمكنه تعديل الجولات'],
    ['All tours', 'Alle Touren', 'كل الجولات'], ['Done · photo', 'Erledigt · Foto', 'تم · مع صورة'], ['Done · no photo', 'Erledigt · kein Foto', 'تم · بدون صورة'], ['Not visited', 'Nicht besucht', 'لم تتم الزيارة'],
    ['Pasted tour', 'Eingefügte Tour', 'جولة ملصقة'], ['Could not load tour', 'Tour konnte nicht geladen werden', 'تعذر تحميل الجولة']
  ];
  const col = L === 'de' ? 1 : 2, X = {}, P = [];
  const rx = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const plain = h => h.replace(/<[^>]+>/g, '');
  if (L !== 'en') E.forEach(e => {
    if (e[0].includes('{0}')) P.push([new RegExp('^' + rx(e[0]).replace(/\\\{(\d)\\\}/g, '([\\s\\S]+?)') + '$'), e[col]]);
    else X[e[0]] = e[col];
  });
  P.sort((a, b) => b[0].source.replace(/\(\[\\s\\S\]\+\?\)/g, '').length - a[0].source.replace(/\(\[\\s\\S\]\+\?\)/g, '').length);
  function tr1(s, depth) {
    if (Object.prototype.hasOwnProperty.call(X, s)) return plain(X[s]);
    if (depth > 3) return null;
    for (const [re, out] of P) {
      const m = re.exec(s);
      if (m) return plain(out).replace(/\{(\d)\}/g, (_, k) => { const c = m[+k + 1]; return tr1(c, depth + 1) || c; });
    }
    return null;
  }
  function tr(s) {
    if (L === 'en' || !s) return s;
    const lead = s.match(/^\s*/)[0], trail = s.match(/\s*$/)[0], k = s.trim();
    if (!k) return s;
    let r = tr1(k, 0);
    if (r == null && k.includes(' · ')) { const parts = k.split(' · '), o = parts.map(p => tr1(p, 0)); if (o.some(x => x != null)) r = parts.map((p, i) => o[i] == null ? p : o[i]).join(' · '); }
    if (r == null && /^[A-Z][a-z]{2}(, [A-Z][a-z]{2})+$/.test(k)) r = k.split(', ').map(p => tr1(p, 0) || p).join(L === 'ar' ? '، ' : ', ');
    return r == null ? s : lead + r + trail;
  }
  window.t = (s, ...a) => tr(a.length ? String(s).replace(/\{(\d)\}/g, (_, k) => a[k]) : s);
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-lang]'); if (b) setLang(b.dataset.lang); });
  document.addEventListener('DOMContentLoaded', () => document.querySelectorAll('[data-lang]').forEach(b => b.classList.toggle('sel', b.dataset.lang === L)));
  if (L === 'en') return;
  const SKIP = 'script,style,textarea,[dir="auto"],[translate="no"],.maplibregl-ctrl-attrib';
  const INLINE = { B: 1, BR: 1, I: 1, STRONG: 1 };
  function doEl(el) {
    if (el.closest && el.closest(SKIP)) return;
    for (const a of ['placeholder', 'aria-label', 'title']) { const v = el.getAttribute && el.getAttribute(a); if (v) { const n = tr(v); if (n !== v) el.setAttribute(a, n); } }
    if (el.childNodes.length > 1 && [...el.children].every(c => INLINE[c.tagName] && !c.id)) {
      const k = el.textContent.replace(/\s+/g, ' ').trim();
      if (Object.prototype.hasOwnProperty.call(X, k)) { el.innerHTML = X[k]; return; }
    }
  }
  function doText(n) {
    const p = n.parentElement; if (!p || p.closest(SKIP)) return;
    const v = n.nodeValue, r = tr(v); if (r !== v) n.nodeValue = r;
  }
  function walk(root) {
    if (root.nodeType === 3) return doText(root);
    if (root.nodeType !== 1) return;
    doEl(root); root.querySelectorAll('*').forEach(doEl);
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n; const list = [];
    while ((n = w.nextNode())) list.push(n);
    list.forEach(doText);
  }
  const start = () => {
    walk(document.body);
    new MutationObserver(ms => {
      for (const m of ms) {
        if (m.type === 'characterData') doText(m.target);
        else if (m.type === 'attributes') doEl(m.target);
        else m.addedNodes.forEach(walk);
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['placeholder', 'aria-label', 'title'] });
  };
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
  const oc = window.confirm.bind(window), op = window.prompt.bind(window), oa = window.alert.bind(window);
  window.confirm = m => oc(tr(String(m)));
  window.prompt = (m, d) => op(tr(String(m)), d);
  window.alert = m => oa(tr(String(m)));
})();
