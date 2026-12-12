# أثر الخير

لعبة قرارات ثلاثية الأبعاد بأسلوب المكعبات، في مدينة واحدة مفتوحة فيها ستة أحياء. كل قرار ينتقل بين الناس عبر علاقاتهم: من شخص إلى من يحبه، إلى من يجاوره، إلى الحي كله. الخير يُلوّن المدينة ويُنيرها، والغلط اليومي يُغيّمها، وفي كل لحظة بابٌ للتوبة والإصلاح.

- بلا موسيقى نهائيًا. كل الأصوات تُولَّد برمجيًا بـWeb Audio (خطوات، رياح، طيور، ماء، جرس إنجاز، نغمة هادئة للغلط).
- بلا إنترنت، بلا إعلانات، بلا شراء داخل التطبيق، بلا تتبع.
- بلا مراحل مقفلة: المدينة كلها ومواقفها متاحة من الدقيقة الأولى.

## التشغيل على الحاسوب

```bash
npm install
npm run dev        # يفتح http://localhost:5173
```

## بناء نسخة الويب

```bash
npm run build      # الناتج في dist/
npm run preview
```

## الفحص قبل كل رفع

```bash
npm run check      # يفحص ملفات البيانات + 64 اختبار منطق
```

## بناء APK على GitHub (الطريقة المعتمدة)

1. أنشئ مستودعًا جديدًا على GitHub وارفعه (الأوامر في نهاية الملف). تأكد أن المستودع **Public** حتى يكون تحميل الـAPK ممكنًا بلا تسجيل دخول.
2. من تبويب **Actions** ستجد workflow اسمه **بناء APK**. يعمل تلقائيًا عند كل push إلى `main`، ويمكن تشغيله يدويًا من زر **Run workflow**.
3. ماذا يفعل: Node ثم `npm ci` ثم `npm run check` ثم `npm run build` ثم `npx cap add android` (إن لم توجد) ثم `npx cap sync` ثم Java 17 ثم `gradlew assembleDebug` ثم يرفع الـAPK كـ**Artifact**، وينشره في **Release** باسم `athar-al-khair.apk`.
4. **تحميل الـAPK بلا حساب**: افتح تبويب **Releases** في المستودع، آخر Release يحتوي قسم Assets، نزّل `athar-al-khair.apk` مباشرة من المتصفح. (الـArtifact يحتاج تسجيل دخول، والـRelease لا يحتاج.)
5. على الهاتف: افتح الملف، واسمح بـ"تثبيت من مصادر غير معروفة" عند الطلب. يعمل على أندرويد 7 (API 24) وأحدث.

نسخة الويب على GitHub Pages: workflow **نشر اللعبة على الويب** يبني وينشر `dist` تلقائيًا. من إعدادات المستودع: Settings ← Pages ← Source: GitHub Actions.

## نسخة Release موقّعة (AAB) للنشر على Google Play

1. أنشئ keystore مرة واحدة على جهازك (احفظه واحفظ كلماته، فقده يعني عدم القدرة على تحديث التطبيق):

```bash
keytool -genkeypair -v -keystore release.keystore -alias athar \
  -keyalg RSA -keysize 2048 -validity 10000 \
  -storepass كلمة_سر_قوية -keypass كلمة_سر_قوية \
  -dname "CN=Athar Al Khair, OU=Game, O=Athar, L=Tripoli, C=LB"
```

2. حوّله إلى base64:

```bash
base64 -w0 release.keystore > keystore.b64
```

3. في المستودع: Settings ← Secrets and variables ← Actions ← New repository secret، وأضف:
   - `KEYSTORE_BASE64` = محتوى `keystore.b64`
   - `KEYSTORE_PASSWORD` = كلمة سر الـkeystore
   - `KEY_ALIAS` = `athar`
   - `KEY_PASSWORD` = كلمة سر المفتاح
4. من تبويب Actions شغّل **بناء نسخة Release موقّعة (AAB)** وحدّد `version_name` و`version_code`. الناتج `app-release.aab` في Artifact وفي Release.

## بنية المشروع

```
index.html                 الواجهة العربية RTL (كل الشاشات)
capacitor.config.json      إعدادات أندرويد (com.atharalkhair.game)
vite.config.js             بناء بمسار نسبي ليعمل على Pages وداخل أندرويد
src/
  main.js                  نقطة البداية: الحلقة، الربط، الحفظ التلقائي
  world.js                 المدينة: بناء المكعبات، الأحياء، النور، السماء، الطقس
  characters.js            الشخصيات: الأجسام، الوجوه، الحركات، الروتين
  situations.js            المواقف: علامة (!)، الاختيار، النتيجة
  chains.js                خوارزمية الأثر (بذرة ثابتة، احتمال ومقدار متناقص)
  progress.js              الطاقة، النور، التوبة، المهمة اليومية، الإنجازات، المشاريع
  camera.js                منظور ثالث + منظور المدينة السينمائي
  input.js                 اللمس: عصا افتراضية، تدوير، لمس
  ui.js                    كل الشاشات والحوارات والسجلات
  audio.js                 كل الأصوات مولّدة برمجيًا، بلا موسيقى
  save.js                  IndexedDB + بديل localStorage + ترحيل النسخ
  settings.js              الجودة، الإتاحة، كشف ضعف الجهاز
  effects.js               الجسيمات، خطوط الأثر، هزة الكاميرا
  style.css                التنسيق العربي RTL
data/
  situations.json          60 موقفًا + 19 قصة متسلسلة
  quotes.json              102 نصًا توجيهيًا بمصادرها
  npcs.json                32 شخصية بعلاقاتها وروتينها
  achievements.json        30 إنجازًا
  projects.json            12 مشروع حي
public/fonts/              خط Cairo وNoto Naskh Arabic (مضمّنة)
public/icons/              أيقونة التطبيق وشاشة البداية
tools/                     فحص البيانات، اختبار المنطق، ضبط أندرويد، صور الاختبار
.github/workflows/         بناء APK + نشر الويب + AAB موقّع
```

## كيف تعدّل المواقف

كل موقف في `data/situations.json` بهذا الشكل:

```json
{
  "id": "mq-01",
  "neighborhood": "mosque",
  "npc": "yusuf",
  "virtue": "trust",
  "title": "محفظة عند باب المسجد",
  "text": "نص الموقف…",
  "choices": [
    { "type": "good", "text": "…", "quoteKey": "trust",
      "neighborhoodLight": 4, "goodEnergy": 3, "affectedMood": 2 },
    { "type": "ignore", "text": "…", "quoteKey": "trust",
      "neighborhoodLight": 0, "goodEnergy": 0, "affectedMood": 0 },
    { "type": "wrong", "text": "…", "quoteKey": "trust",
      "neighborhoodLight": -5, "goodEnergy": -3, "affectedMood": -3,
      "repair": { "label": "أعتذر وأردّ ما أخذت", "light": 7, "goodEnergy": 4, "quoteKey": "repentance" } }
  ],
  "require": { "goodEnergy": 0, "neighborhoodLight": 0, "afterSituation": null },
  "repeatable": false,
  "story": "story-mosque-wallet",
  "order": 1
}
```

قواعد:
- `type` واحد من `good` / `ignore` / `wrong`، والثلاثة دائمًا متاحة للاعب.
- `quoteKey` يجب أن يوجد في `data/quotes.json`.
- خيار `wrong` يجب أن يحتوي `repair`، ونور الإصلاح أكبر من أثر الغلط (الفحص `npm run validate` يتحقق من ذلك).
- `afterSituation` يربط أجزاء القصة المتسلسلة فقط. لا تضع شروط طاقة أو نور: اللعبة بلا بوابات.
- `neighborhood` واحد من: `mosque`, `market`, `residential`, `park`, `school`, `care`.
- `npc` يجب أن يوجد في `npcs.json`.

## كيف تعدّل النصوص التوجيهية

كل النصوص في ملف واحد: `data/quotes.json`. لكل نص `key` (يُربط بالخيارات) و`type` و`text` و`source`.

**مراجعة إلزامية قبل النشر**: يجب أن يراجع هذا الملف شخص مختص بالعلوم الشرعية، ويتحقق من:
1. نص كل آية حرفيًا ومطابقته للمصحف.
2. رقم الآية واسم السورة.
3. صحة نسبة كل حديث، وكتابه، وراويه، ودرجته.
4. أن الحِكم العامة (`type: wisdom`) لا تُنسب إلى أحد. المصدر مكتوب: «حكمة عامة، غير منسوبة إلى أحد».

الملف مضبوط على `"reviewRequired": true`، ولم يُدرج فيه أي نص غير متأكد منه. ما لم يتأكد مصدره ذُكر كحكمة عامة.

## كيف تعدّل المدينة والأحياء

في `src/world.js`:
- `NB_INFO`: اسم كل حي ومركزه ولون أرضه.
- `WP_NAMES` و`WP_OFFSETS`: نقاط التنقل داخل كل حي (يجب أن تطابق أسماء `waypoint` في `npcs.json`).
- `_buildMosque` / `_buildMarket` / `_buildPark` / `_buildSchool` / `_buildCare` / `_buildHouses`: شكل كل حي بالمكعبات.
- `_applyLight`: كيف يتحول رقم النور (0–100) إلى تشبّع لون وإضاءة نوافذ ونمو ورود.
- `_applySky`: ألوان السماء والضباب حسب متوسط نور المدينة ودورة النهار.

## كيف تعدّل الشخصيات

`data/npcs.json`: الاسم والعمر والمهنة والحي والألوان (`appearance`) والروتين اليومي (`routine`) والعلاقات (`relationships`). العلاقات هي التي ينقل عبرها الأثر، فكلما زادت العلاقات انتشر الأثر أبعد.
`src/characters.js`: شكل الجسم والوجه والحركات.

## اختبارات ومراجعة

```bash
npm run validate   # بنية البيانات والمراجع والتغطية
npm run test       # 64 اختبار منطق: الأثر، الطاقة، التوبة، المهمة اليومية، الحفظ، الإنجازات، المشاريع
node tools/smoke.mjs   # اختبار بمتصفح حقيقي (يحتاج npx playwright install chromium)
```

### قائمة تحقق يدوية

- [ ] ابدأ لعبة جديدة، واختر الاسم والألوان، وتأكد أن اللون يظهر على الشخصية.
- [ ] امشِ في كل حي من الأحياء الستة وتأكد أن المدينة كاملة من البداية.
- [ ] افتح موقفًا واختر «خير»: ترتفع طاقة الخير ونور الحي، وتظهر عبارة بمصدرها.
- [ ] اختر «غلط»: ينخفض النور، ثم عد إلى نفس الشخصية ونفّذ «الإصلاح» وتأكد أن النور عاد أعلى من قبل.
- [ ] انتظر سلسلة الأثر ثم افتح «شوف الأثر» وتأكد أن الحلقات تظهر خطوة بخطوة بأسماء الشخصيات.
- [ ] «شوف المدينة»: الكاميرا ترتفع، اضغط حيًا فتظهر حالته، ثم «انتقل إلى هنا».
- [ ] المهمة اليومية: اعمل خيرًا واحدًا وتأكد أن السلسلة زادت يومًا.
- [ ] أغلق اللعبة وافتحها: الطاقة والنور والسجل والإعدادات كما تركتها.
- [ ] الإعدادات: غيّر الجودة والصوت وحجم الأزرار وتقليل الحركة وتأكد أن الأثر يظهر فورًا.
- [ ] ضع الجهاز في الخلفية وأعد: الرسم يتوقف ثم يستأنف بلا قفزة.
- [ ] راجع `data/quotes.json` مع مختص قبل النشر.

## أوامر Termux (رفع المشروع)

```bash
pkg update && pkg install git nodejs-lts
cd ~/athar-al-khair          # مجلد المشروع بعد فك الضغط
git init
git add .
git commit -m "أثر الخير: النسخة الأولى"
git branch -M main
git remote add origin https://github.com/اسم_المستخدم/athar-al-khair.git
git push -u origin main
```

بعد الرفع: Actions ← بناء APK ← انتظر ← Releases ← نزّل `athar-al-khair.apk`.

## الأداء

- ثلاثة مستويات جودة (منخفض/متوسط/عالي) تغيّر دقة الرسم والظلال ومدى الرؤية.
- كشف تلقائي: إذا نزل الإطار تحت 26 لمدة قصيرة تُخفَّض الجودة تلقائيًا، ويظهر تنبيه لطيف.
- المدينة مبنية بهندسة مدموجة لكل حي (رسم قليل، ألوان بدل خامات ثقيلة).
- الرسم يتوقف عند خروج التطبيق للخلفية ويستأنف عند الرجوع.

## حقوق

الكود والتصميم لهذا المشروع. الخطوط: Cairo وNoto Naskh Arabic بترخيص SIL Open Font License. لا موسيقى ولا ملفات صوت محمية.

**المطوّر: قاسم الصفدي**
