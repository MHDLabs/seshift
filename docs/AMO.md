# Mozilla Add-ons listing

Prepared from the shipped implementation (version 1.0.0). Verify every
statement against the built package before submitting; do not edit the
listing to promise behavior the code does not have.

## Short description (English)

Switch accounts. Keep sessions separate.

## Full description (English)

Seshift helps you keep multiple accounts for the same website in separate
Firefox containers and switch between them without repeatedly signing out.

- Create named profiles for the current website. Every profile gets a
  fresh, empty Firefox container. You sign in manually in the new tab;
  Seshift never copies cookies, passwords, or session data.
- Switch in a new tab, or replace the current tab only after the
  destination has loaded. If the destination cannot be created or its
  navigation fails, your current tab is left open.
- Manage all profiles in one place: rename them, change their supported
  color and icon, search by website or name, and delete them. Deleting
  closes only the tabs in that profile's container, then removes the
  container.
- If a container is removed outside Seshift, its profile is shown as
  missing instead of being silently deleted. You can recreate its
  container or remove the profile record.
- Everything stays local in Firefox. There is no account, backend, cloud
  sync, telemetry, or analytics.

Websites are identified by their registrable domain (Public Suffix List,
including private suffixes), so subdomains of the same site share a
profile list while tenants such as `user.github.io` stay separate.
Localhost and IP addresses use a normalized origin key.

Limits, stated plainly: Firefox containers separate browser storage, but
they do not hide your IP address or browser fingerprint, and a container
is not restricted to one website. Seshift does not promise forensic
erasure of data when a container is removed.

## Full description (Persian)

Seshift به شما کمک می‌کند چند حساب برای یک وب‌سایت را در Containerهای
جداگانهٔ Firefox نگه دارید و بدون خروج مکرر از حساب، بین آن‌ها جابه‌جا شوید.

- برای وب‌سایت فعلی پروفایل‌های نام‌گذاری‌شده بسازید. هر پروفایل یک
  Container تازه و خالی می‌گیرد و شما خودتان در تب جدید وارد حساب
  می‌شوید؛ Seshift هیچ‌وقت Cookie، رمز عبور یا دادهٔ نشست را کپی نمی‌کند.
- در تب جدید جابه‌جا شوید، یا فقط بعد از بارگذاری مقصد، تب فعلی را
  جایگزین کنید. اگر مقصد ساخته نشود یا ناوبری آن شکست بخورد، تب فعلی
  باز می‌ماند.
- همهٔ پروفایل‌ها را در یک جا مدیریت کنید: تغییر نام، رنگ و آیکون،
  جستجو بر اساس وب‌سایت یا نام، و حذف. حذف فقط تب‌های همان Container را
  می‌بندد و سپس Container را حذف می‌کند.
- اگر Containerای خارج از Seshift حذف شود، پروفایل آن به‌جای حذف
  بی‌صدا، «گمشده» نمایش داده می‌شود و می‌توانید Container آن را
  دوباره بسازید یا رکورد پروفایل را حذف کنید.
- همه‌چیز به‌صورت محلی در Firefox می‌ماند. هیچ حساب کاربری، Backend،
  Sync ابری، Telemetry یا Analyticsای وجود ندارد.

وب‌سایت‌ها با دامنهٔ قابل‌ثبت (Public Suffix List، شامل Private Suffixها)
شناخته می‌شوند؛ پس زیردامنه‌های یک سایت فهرست پروفایل مشترکی دارند، اما
مستأجرهایی مثل `user.github.io` جدا می‌مانند. Localhost و آدرس‌های IP
از کلید مبدأ نرمال‌شده استفاده می‌کنند.

محدودیت‌ها، به‌صراحت: Containerهای Firefox داده‌های مرورگر را جدا
می‌کنند، اما IP یا Fingerprint مرورگر را پنهان نمی‌کنند و Container به
یک وب‌سایت محدود نیست. Seshift پاک‌سازی Forensic داده‌ها را هنگام حذف
Container تضمین نمی‌کند.

## Categories and tags

- Category: Privacy & Security (primary); Productivity (secondary, if the
  form allows one secondary category).
- Tags: containers, accounts, profiles, multi-account, session.

## Support and source

- Support URL: https://github.com/MHDLabs/seshift/issues
- Source code: https://github.com/MHDLabs/seshift
- License: GPL-3.0-only
- Privacy policy: the extension collects no data and transmits nothing;
  the in-extension About section and `docs/PRIVACY.md` state the full
  model. The manifest declares
  `data_collection_permissions.required: ["none"]`.

## Screenshots

Use only real screenshots taken from the implemented extension in
Firefox (popup on a real website, profile manager, delete confirmation).
Do not use mockups. Screenshots are not part of the extension package;
they are uploaded through the AMO dashboard.

Status (6 December 2026): the profile manager / options page was
captured from the shipped build in headless Firefox ESR 153.8.0 and
is kept with the test artifacts outside the repository. A popup
screenshot could not be captured in this environment: headless
Firefox does not render extension popup panels in screenshots and
does not expose them as scriptable browsing contexts. It must be
captured in a headed Firefox run before submission; do not substitute
a mockup or a screenshot of the popup page loaded as a tab.

## Source package

The AMO source package is the repository source at the release commit,
excluding `node_modules/`, `dist/`, and `web-ext-artifacts/`. Build it
with `npm install && npm run build`; the release package is produced by
`npm run package` (`web-ext build` from `dist/`).

## Submission checklist

- [ ] `web-ext lint` passes with 0 errors on the release package.
- [ ] Manifest permissions match `docs/PRIVACY.md` and the code.
- [ ] No remote code, no network requests from the extension, no cookie
      or credential reads in the built package (`npm run lint`).
- [ ] Screenshots are real captures from the shipped build.
- [ ] Listing text matches actual behavior.
- [ ] Firefox versions tested are recorded in `docs/INTEGRATION.md`.
