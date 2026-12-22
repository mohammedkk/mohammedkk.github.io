# Local encrypted Firestore backup / النسخ الاحتياطي المحلي المشفّر

This tool is intentionally **not** a web page, cloud function, scheduled job, or GitHub artifact containing data. Run it on a trusted, encrypted local computer. It uses existing Google Application Default Credentials (ADC) with Firestore read access only; it does not create service accounts, enable billing, or write to Firebase. Prefer a dedicated existing read-only identity where possible. The two allowed production projects are `ee-hub-59690` and `exam-test2026`.

## طريقة الاستخدام (Windows PowerShell، من مجلد المستودع)

1. ثبّت Node.js 20+ وGoogle Cloud SDK من المواقع الرسمية. افتح الطرفية على جهازك الآمن. جهّز مجلداً خاصاً **خارج** مجلد المستودع، مثل `C:\SecureBackups`، واضبط صلاحياته بحيث لا يقرأه غيرك، وفعّل تشفير القرص. لا تستخدم مجلداً مزامناً عاماً.
2. سجّل الدخول محلياً عبر حساب مصرح له بقراءة Firestore:

   ```powershell
   gcloud auth application-default login
   ```

   لا ترسل رمز الوصول أو ملف اعتماد ADC إلى أحد. يجب عدم حفظ الاعتماد في الموقع.
3. افحص حصة القراءة في Firebase Console أولاً، ثم نفّذ كل مشروع على حدة في وقت هادئ:

   ```powershell
   node scripts/firestore-backup.mjs backup --project ee-hub-59690 --out "C:\SecureBackups\site-2026-12-22.eehub.enc" --max-docs 5000
   node scripts/firestore-backup.mjs backup --project exam-test2026 --out "C:\SecureBackups\exams-2026-12-22.eehub.enc" --max-docs 5000
   ```

   ستُطلب عبارة مرور قوية (16 حرفاً على الأقل) مرتين دون عرضها. لا تستخدم كلمة مرور حساب Google. احفظ العبارة في مدير كلمات مرور موثوق منفصل عن الملفات. لا يوجد ملف واضح النص.
4. الأداة تتحقق من كل نسخة مباشرة بعد إنشائها. للتحقق مرة أخرى:

   ```powershell
   node scripts/firestore-backup.mjs verify --file "C:\SecureBackups\site-2026-12-22.eehub.enc"
   ```

   تظهر هوية المشروع ووقت اللقطة وعدد المستندات فقط، دون أي محتوى.
5. احتفظ بنسختين مشفرتين في وسيطين آمنين منفصلين؛ راجع سلامة النسخ دورياً. إذا أنشأت ADC خصيصاً لهذا العمل ولم تعد تحتاج إليه، يمكنك إزالته بـ `gcloud auth application-default revoke`.

## الحدود والضمانات

- AES-256-GCM مع مفتاح مشتق بـ scrypt، وملح وIV عشوائيان لكل نسخة؛ لا يُكتب النص الصريح إلى القرص. التشفير والتحقق ورفض العبث اختُبرت ببيانات اصطناعية، وليس ببيانات الطلبة.
- يستخدم Firestore REST ListDocuments مع recursive وreadTime ثابت لكل الصفحات داخل نافذة الساعة الواحدة. يدعم أنواع الحقول الأصلية عبر REST. إذا لم يدعم المشروع طلب القراءة أو فشل التحقق أو تجاوز الحد، لا تعتمد النسخة. لا يفعّل الأداة أي ميزات مدفوعة.
- الحد الافتراضي 5,000 مستند لكل تشغيل (حد قابل للاختيار حتى 10,000). قد تُحتسب قراءة إضافية عند اكتشاف تجاوز الحد، وقد تختلف تكلفة الاستعلام الفعلية. لا تعتبره ضماناً للحصة المتبقية. الحد الأقصى لحجم الملف 200 MiB. إذا تجاوزت القراءة الحد تُرفض النسخة الناقصة؛ لا تُشغّل الأداة مراراً بصورة عشوائية.
- النسخة تشمل مستندات Firestore فقط في قاعدة (default)، لا Firebase Authentication أو Storage أو قواعد/فهارس منفصلة أو بيانات خارج المشروع. لا يوجد استرجاع آلي حتى الآن؛ يجب اختبار خطة الاسترجاع المعزولة وعدم الكتابة مباشرةً إلى الإنتاج. هذه أداة تصدير مشفر محلية وليست خدمة Backup الرسمية.
- الملف .eehub.enc وملفات الاعتماد لا ترفع إلى GitHub أو إلى الموقع العام. الأداة تمنع اختيار مسار داخل مجلد المستودع وترفض استبدال ملف موجود.

Documentation: [Firestore list API](https://docs.cloud.google.com/firestore/docs/reference/rest/v1/projects.databases.documents/list) · [Free usage limits](https://firebase.google.com/docs/firestore/quotas) · [ADC](https://docs.cloud.google.com/sdk/gcloud/reference/auth/application-default/login).

Synthetic tests: `node --test scripts/firestore-backup.test.mjs`.
