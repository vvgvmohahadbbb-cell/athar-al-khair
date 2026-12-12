#!/usr/bin/env node
/** يحقن إعدادات توقيع الإصدار في android/app/build.gradle من متغيرات البيئة. */
import fs from 'node:fs';
import path from 'node:path';

const p = path.resolve(import.meta.dirname, '..', 'android', 'app', 'build.gradle');
if (!fs.existsSync(p)) { console.error('✗ android/app/build.gradle غير موجود'); process.exit(1); }
let s = fs.readFileSync(p, 'utf8');

const storePass = process.env.KEYSTORE_PASSWORD || '';
const alias = process.env.KEY_ALIAS || '';
const keyPass = process.env.KEY_PASSWORD || '';
if (!storePass || !alias) { console.error('✗ أسرار التوقيع ناقصة'); process.exit(1); }

if (!/signingConfigs\s*\{/.test(s)) {
  s = s.replace(/android\s*\{/, `android {
    signingConfigs {
        release {
            storeFile file('../release.keystore')
            storePassword System.getenv("KEYSTORE_PASSWORD")
            keyAlias System.getenv("KEY_ALIAS")
            keyPassword System.getenv("KEY_PASSWORD")
        }
    }`);
}
if (!/signingConfig\s+signingConfigs\.release/.test(s)) {
  s = s.replace(/buildTypes\s*\{\s*release\s*\{/, `buildTypes {
        release {
            signingConfig signingConfigs.release`);
}

const versionName = process.env.VERSION_NAME;
const versionCode = process.env.VERSION_CODE;
if (versionName) s = s.replace(/versionName\s+"[^"]*"/, `versionName "${versionName}"`);
if (versionCode) s = s.replace(/versionCode\s+\d+/, `versionCode ${versionCode}`);

fs.writeFileSync(p, s, 'utf8');
console.log('✓ إعدادات التوقيع جاهزة');
