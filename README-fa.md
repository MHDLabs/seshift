<div dir="rtl">

# Seshift

<p align="center">
  <strong>بین حساب‌ها جابه‌جا شو، نشست‌ها را جدا نگه دار.</strong>
</p>

<p align="center">
  یک مدیر سبک و محلی برای پروفایل حساب‌های مختلف در Firefox
</p>

<p align="center">
  <a href="README.md">English</a> ·
  <a href="docs/PRODUCT.md">مشخصات محصول</a> ·
  <a href="docs/ARCHITECTURE.md">معماری</a> ·
  <a href="docs/ROADMAP.md">نقشه راه</a> ·
  <a href="docs/RESEARCH.md">تحقیقات</a>
</p>

> **وضعیت پروژه:** پیاده‌سازی انجام شده است. فازهای ۱ تا ۳ کامل و تست‌شده‌اند (نقشه راه را ببینید). تست یکپارچه‌سازی با Firefox واقعی و ارسال به Mozilla Add-ons (فاز ۴) در جریان است و افزونه هنوز منتشر نشده است.

## Seshift چیست؟

Seshift یک افزونه مخصوص Firefox است که اجازه می‌دهد برای یک وب‌سایت چند پروفایل حساب بسازی و هرکدام را در یک Firefox Container مستقل نگه داری.

مثلاً می‌توانی برای GitHub پروفایل شخصی، کاری و آزمایشی داشته باشی. هر پروفایل Container تازه خودش را دارد و باید در آن جداگانه وارد حساب شوی.

## قرار است چه چیزی بسازیم؟

- ساخت چند پروفایل نام‌گذاری‌شده برای یک وب‌سایت
- ساخت Container تازه و خالی برای هر پروفایل
- جابه‌جایی به پروفایل در تب جدید یا جایگزینی تب فعلی
- نگهداری اطلاعات مدیریتی پروفایل‌ها به‌صورت محلی در Firefox
- سپردن Cookieها و داده‌های نشست به خود Firefox
- حذف پروفایل با بستن تب‌های مربوط و سپس حذف Container آن

Seshift رمز عبور یا Cookie را نمی‌خواند، کپی نمی‌کند و در پایگاه داده خودش ذخیره نمی‌کند.

## محدوده پشتیبانی

- Firefox Desktop نسخه 153.0 به بعد، در کانال Stable و ESR
- بدون پشتیبانی از Chrome، Chromium، Safari و Firefox Android
- بدون Backend، Cloud، Telemetry، Analytics یا Sync
- بدون Password Manager و ذخیره اطلاعات ورود
- بدون VPN، Proxy، مخفی‌سازی IP یا تغییر Fingerprint

Containerها داده‌هایی مثل Cookie را از Containerهای دیگر جدا می‌کنند؛ اما IP و مشخصات دستگاه و مرورگر را پنهان نمی‌کنند. همچنین هر Container یک فضای مرور مستقل است. اگر داخل پروفایل یک سایت دیگر را باز کنی، آن سایت هم ممکن است داده‌های خودش را در همان Container ذخیره کند.

## تصمیم‌های فنی

| موضوع | تصمیم |
|---|---|
| مرورگر | Firefox Desktop 153.0+، شامل Stable و ESR |
| تشخیص سایت | دامنه قابل‌ثبت با Public Suffix List و در نظر گرفتن Private Suffixها |
| ساخت پروفایل | Container کاملاً تازه و خالی |
| انتقال نشست | وجود ندارد؛ کاربر دوباره Login می‌کند |
| حذف پروفایل | بستن تب‌های همان Container و سپس حذف آن |
| سوییچ | بازکردن در تب جدید یا جایگزینی تب فعلی |
| ذخیره‌سازی | فقط metadata در storage.local |
| ارتباط شبکه | بدون سرور، Cloud، Telemetry یا Analytics |
| مجوز | GPL-3.0-only |

### وضعیت Phase 0

فاز اعتبارسنجی فنی با بررسی مستندات رسمی Mozilla تکمیل شد. افزونه آزمایشی جداگانه ساخته نمی‌شود. تست‌های واقعی API و چرخه عمر Container در کنار پیاده‌سازی اصلی و مرحله آماده‌سازی انتشار انجام خواهند شد.

## توسعه

به Node.js 20+ و npm نیاز است.

```sh
npm install
npm test        # تست‌های Vitest
npm run typecheck
npm run build   # ساخت نسخه نهایی در dist/
npm run webext:lint  # بررسی web-ext روی بسته ساخته‌شده
```

برای آزمایش موقت در Firefox، از `about:debugging` → «This Firefox» → «Load Temporary Add-on» استفاده کنید و `dist/manifest.json` را انتخاب کنید. برای تست از یک پروفایل موقت Firefox استفاده کنید؛ هرگز جریان‌های حذف را روی پروفایل شخصی آزمایش نکنید.

## اصول توسعه

این پروژه از روش توسعه [Ponytail](https://github.com/DietrichGebert/ponytail) پیروی می‌کند: ابتدا مسئله و کد مرتبط را کامل بفهم، بعد کوچک‌ترین راه‌حل کامل را انتخاب کن. امنیت، اعتبارسنجی، دسترس‌پذیری و جلوگیری از از‌دست‌رفتن داده قابل حذف نیستند.

قبل از هر تغییر، [AGENTS.md](AGENTS.md) را بخوان.

## مستندات

- [مشخصات محصول](docs/PRODUCT.md)
- [معماری فنی](docs/ARCHITECTURE.md)
- [نقشه راه](docs/ROADMAP.md)
- [تحقیقات فنی و رقبا](docs/RESEARCH.md)
- [مدل حریم خصوصی](docs/PRIVACY.md)
- [مدل امنیتی](docs/SECURITY.md)
- [تصمیم‌های پروژه](docs/DECISIONS.md)
- [راهنمای مشارکت](CONTRIBUTING.md)

## مجوز

این پروژه تحت مجوز [GNU GPL نسخه ۳، فقط همین نسخه](LICENSE) منتشر می‌شود.

</div>
