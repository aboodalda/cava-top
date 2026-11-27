# Cava Top — المنيو

## 1) الشعار (مهم)
استبدل ملف `logo.png` بشعار المطعم (مربع، يفضّل 512×512، خلفية شفافة أو داكنة).
- يظهر في شاشة البداية المتحركة + الواجهة + أيقونة التطبيق عند التثبيت.
- ألوان المنيو تُستخرج تلقائياً من الشعار. لتثبيت اللون الذهبي: `AUTO_THEME = false` أعلى سكربت `index.html`.
- بعد تغيير الشعار بعد النشر: غيّر `cava-shell-v1` إلى `v2` في `sw.js` ليتحدّث عند الزبائن.

## 2) قواعد Firestore للإحصاءات (مرة واحدة)
في Firebase Console ← Firestore ← Rules أضف داخل `match /databases/{database}/documents`:

```
match /stats/{day} {
  allow read: if request.auth != null;
  allow create, update: if request.resource.data.keys().hasOnly(
    ['date','visits','installs','cartAdds','hours','views','adds']);
}
```
بدونها: تعمل إحصاءات الطلبات والمبيعات، أما الزيارات والمشاهدات فلن تُسجَّل.

## 3) روابط الطاولات (QR)
`https://YOUR-SITE/?table=5` يعبّي رقم الطاولة تلقائياً عند الزبون.

## الملفات
- `index.html` واجهة الزبون (ملف واحد، بدون مكتبات ثقيلة)
- `admin.html` / `admin.js` لوحة التحكم (+ تبويب الإحصاءات)
- `sw.js` / `manifest.json` للتثبيت كتطبيق وللسرعة
