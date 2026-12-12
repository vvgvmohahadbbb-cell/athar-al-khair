#!/usr/bin/env node
/**
 * يضبط مشروع أندرويد بعد `npx cap add android`:
 * قفل أفقي، ملء الشاشة، minSdk 24، هدف SDK 34، واسم التطبيق العربي.
 * يعمل أكثر من مرة بأمان (idempotent).
 */
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..', 'android');
if (!fs.existsSync(root)) {
  console.error('✗ مجلد android غير موجود. شغّل: npx cap add android');
  process.exit(1);
}

const read = (p) => fs.readFileSync(p, 'utf8');
const write = (p, s) => fs.writeFileSync(p, s, 'utf8');
const edit = (file, fn) => {
  const p = path.join(root, file);
  if (!fs.existsSync(p)) { console.warn('تخطي (غير موجود): ' + file); return; }
  const before = read(p);
  const after = fn(before);
  if (after !== before) { write(p, after); console.log('✓ ' + file); }
  else console.log('= ' + file + ' (بلا تغيير)');
};

// 1) AndroidManifest: أفقي مقفول + ملء الشاشة + بلا أذونات غير لازمة
edit('app/src/main/AndroidManifest.xml', (s) => {
  let out = s;
  if (!/android:screenOrientation=/.test(out)) {
    out = out.replace('<activity', '<activity\n            android:screenOrientation="sensorLandscape"');
  } else {
    out = out.replace(/android:screenOrientation="[^"]*"/, 'android:screenOrientation="sensorLandscape"');
  }
  if (!/android:configChanges=/.test(out)) {
    out = out.replace('<activity', '<activity\n            android:configChanges="orientation|keyboardHidden|keyboard|screenSize|locale|smallestScreenSize|screenLayout|uiMode|density|fontScale"');
  }
  if (!/android:resizeableActivity=/.test(out)) {
    out = out.replace('<activity', '<activity\n            android:resizeableActivity="false"');
  }
  if (!/android:hardwareAccelerated=/.test(out)) {
    out = out.replace('<application', '<application\n        android:hardwareAccelerated="true"');
  }
  if (!/android:allowBackup=/.test(out)) {
    out = out.replace('<application', '<application\n        android:allowBackup="true"');
  }
  // أذونات: Capacitor يضيف INTERNET لخادم الملفات المحلي فقط. نزيل أي إذن آخر.
  out = out.replace(/\s*<uses-permission android:name="android\.permission\.(?!INTERNET)[^"]*"\s*\/>/g, '');
  return out;
});

// 2) variables.gradle: minSdk 24 و هدف 34
edit('variables.gradle', (s) => s
  .replace(/minSdkVersion\s*=\s*\d+/, 'minSdkVersion = 24')
  .replace(/compileSdkVersion\s*=\s*\d+/, 'compileSdkVersion = 34')
  .replace(/targetSdkVersion\s*=\s*\d+/, 'targetSdkVersion = 34'));

// 3) styles.xml: ملء الشاشة وبلا شريط عنوان
const stylesCandidates = [
  'app/src/main/res/values/styles.xml'
];
for (const f of stylesCandidates) {
  edit(f, (s) => {
    let out = s;
    if (!/windowFullscreen/.test(out)) {
      out = out.replace('</style>', '        <item name="android:windowFullscreen">true</item>\n        <item name="android:windowLayoutInDisplayCutoutMode">shortEdges</item>\n    </style>');
    }
    if (!/windowActionModeOverlay/.test(out)) {
      out = out.replace('</style>', '        <item name="android:windowActionModeOverlay">true</item>\n    </style>');
    }
    return out;
  });
}

// 4) الاسم العربي للتطبيق في strings.xml
edit('app/src/main/res/values/strings.xml', (s) =>
  s.replace(/<string name="app_name">[^<]*<\/string>/, '<string name="app_name">أثر الخير</string>')
   .replace(/<string name="title_activity_main">[^<]*<\/string>/, '<string name="title_activity_main">أثر الخير</string>'));

// 5) أيقونة التطبيق: ننسخ أيقونتنا فوق أيقونات Capacitor الافتراضية
const iconSrc = path.resolve(import.meta.dirname, '..', 'public', 'icons');
const resDir = path.join(root, 'app/src/main/res');
const sizes = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
if (fs.existsSync(iconSrc)) {
  for (const [d, px] of Object.entries(sizes)) {
    const dir = path.join(resDir, 'mipmap-' + d);
    const src = path.join(iconSrc, `icon-${px}.png`);
    if (!fs.existsSync(src)) continue;
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    for (const name of ['ic_launcher.png', 'ic_launcher_round.png', 'ic_launcher_foreground.png']) {
      fs.copyFileSync(src, path.join(dir, name));
    }
    console.log('✓ أيقونة ' + d);
  }
  const splash = path.join(iconSrc, 'splash-1024.png');
  if (fs.existsSync(splash)) {
    for (const [d] of Object.entries(sizes)) {
      const dir = path.join(resDir, 'drawable-' + d);
      if (!fs.existsSync(dir)) continue;
      const target = path.join(dir, 'splash.png');
      if (fs.existsSync(target)) fs.copyFileSync(splash, target);
    }
  }
}
console.log('\nتم ضبط مشروع أندرويد.');
