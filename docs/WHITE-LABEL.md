# Cutting a new client instance (white-label procedure)

**العربية في نهاية الملف.**

This repo is built so that one codebase can be deployed as several separate
products, each with its own repository, its own server and its own demo. All the
differences between clients live in one folder: `src/branding/`.

You cut a new client by copying the repo, changing the branding file, changing
the demo data file, setting the environment, deploying and seeding. Nothing in
the business logic changes.

Time: about 10 minutes of work plus build and deploy time.

---

## 1. What lives in the branding layer

| File | What it controls |
| --- | --- |
| `src/branding/brand.config.ts` | **The only file most clients need.** Product name (ar/en), short name, tagline, description, welcome line, logo, favicon, PWA icons, colour palette (light + dark), theme colour, default locale, default currency and symbol, tax label and default rate, fiscal year start, decimal places, email sender name/address, demo account credentials, and the company profile (name, address, tax number, commercial register, phone, email, website, document logo, invoice footer, branches). |
| `src/branding/demo-dataset.ts` | Demo catalogue: categories, products, customers, suppliers, employees. This is what makes a fresh demo look like the client's own business. |
| `public/brand/` | Logo, favicon and PWA icons. Drop the client's files here and point `brand.logo.src` / `brand.favicon.src` at them. |
| `docs/presets/*.brand.ts` | Ready-made, type-checked brand configs (Masar, CGC placeholder, Ayman placeholder). Copy one over `brand.config.ts`. |
| `docs/presets/demo-template.ts` | Empty demo dataset skeleton to fill in. |

Everything else reads from those files:

- page titles, browser tab suffix, manifest, favicon, theme colour → `src/branding/metadata.ts`
- accent colours, sidebar highlight, chart series → `src/branding/theme.ts`
- product name inside translations (app name, welcome, search placeholder) → `src/branding/messages.ts`
- invoice / purchase order / payslip headers, ZATCA seller name, document fallbacks → `src/branding/index.ts`
- export filenames (`masar_products.csv`), log app name, default database name, backup commands → `src/branding/files.ts` and `src/lib/*`
- seeded company profile, branches (warehouses), admin account → `prisma/seed-prod.ts`
- seeded catalogue, customers, suppliers, employees → `prisma/seed.ts` + `demo-dataset.ts`

A guard test (`src/branding/__tests__/brand.test.ts`) fails the build if anyone
writes the product name back into the app or the seeds. Run it after rebranding:

```bash
npm run brand:check
```

---

## 1b. Read this before editing any translation

**The repo carries two live message bundles and they are not the same copy:**

| Folder | Who reads it |
| --- | --- |
| `src/messages/ar.json`, `src/messages/en.json` | the running app (`src/i18n/request.ts`) |
| `messages/ar.json`, `messages/en.json` | the i18n completeness test (`src/lib/__tests__/i18n-keys.test.ts`) |

**Both pairs must stay identical.** Editing only one of them gives you a screen
that still shows the old text, or a green test suite that proves nothing. Change
both, then run `npm test`. After any merge or rebase, check they still match:

```bash
diff messages/ar.json src/messages/ar.json && diff messages/en.json src/messages/en.json
```

Both diffs must be empty. When resolving a merge in these four files, resolve by
key path and take the union of keys; never resolve by taking one side whole.

Branding does not depend on either copy: product names are injected at request
time from `src/branding/brand.config.ts` (`src/branding/messages.ts`), so a
rebrand does not need a translation edit. This duplication only bites when you
add or change a *label*.

---

## 2. Cut the instance (checklist)

### 2.1 Copy the repo

Each client is a separate repository, not a branch.

```bash
# On GitHub: create an empty private repo, e.g. cgc-erp, then:
git clone https://github.com/ga5e8je99/erp-system.git cgc-erp
cd cgc-erp
git remote rename origin upstream          # keep the original as "upstream"
git remote add origin https://github.com/ga5e8je99/cgc-erp.git
git push -u origin main
```

Keeping `upstream` is what makes later fixes cheap. See `docs/UPSTREAM-SYNC.md`.

### 2.2 Set the branding

Open `src/branding/brand.config.ts` and either edit the values in place or paste
a preset over the `brand` object:

```bash
# Example: start from the CGC placeholder, then edit names/colours/tax details
sed -n '/^export const cgcBrand/,/^};/p' docs/presets/cgc.brand.ts
```

Values to change every time:

1. `slug` — short lowercase key. Used for database name, container names, export
   filenames, log app name. Example: `cgc`.
2. `name` / `shortName` / `tagline` / `description` / `welcome` — both `ar` and `en`.
3. `logo.src` and `favicon.src` — put the client's files in `public/brand/`.
   Until they send a logo, point at `/brand/logo-neutral.svg`.
4. `colors.light` / `colors.dark` — `primary`, `accent`, `ring`, `chart`. Any CSS
   colour works (hex is easiest). `themeColor` and `splashBackground` must be hex.
5. `locale` — `currency`, `currencySymbol`, `numberLocale`, `timezone`,
   `taxLabel`, `defaultTaxRate`. **Confirm these with the client before the
   first invoice**; they end up on printed tax invoices.
6. `email` — sender name and address.
7. `demo` — `emailDomain`, `adminEmail`, `demoEmail`, `demoPassword`.
8. `company` — legal name, tax number, commercial register, address, phone,
   website, document logo, invoice footer, and `branches` (each branch becomes a
   warehouse; exactly one must have `isDefault: true`).

### 2.3 Set the demo data

Replace `src/branding/demo-dataset.ts` with the client's catalogue, customers,
suppliers and staff. Start from `docs/presets/demo-template.ts`.

Keep the shapes: `prisma/seed.ts` reads those exact fields. Department codes
(`MGMT`, `FIN`, `SALES`, `LOG`) and position codes (`GM`, `FM`, `ACC`, `SM`,
`REP`, `WH_MGR`, `WH_KPR`, `LOG_SUP`) are created by `prisma/seed-prod.ts`.

If the client has no demo and should start empty, set `SEED_DEMO_DATA=false`.

### 2.4 Set the environment

```bash
cp .env.example .env
```

Fill in:

```env
APP_SLUG="cgc"                                   # must equal brand.slug
DATABASE_URL="postgresql://user:pass@host:5432/cgc_erp?schema=public"
AUTH_SECRET="<openssl rand -base64 32>"
CRON_SECRET="<openssl rand -hex 24>"
NEXT_PUBLIC_APP_URL="https://erp.cgc.example"
ADMIN_INITIAL_PASSWORD="<strong password>"
SEED_DEMO_DATA="true"                            # first deploy only, then "false"
```

`APP_SLUG` names the Docker containers, volumes and default database, so two
instances on one server do not collide.

### 2.5 Build and deploy

Docker (recommended, one server per client):

```bash
docker compose up -d --build          # builds, runs migrations, starts the app
docker compose exec app npx tsx prisma/seed-prod.ts   # company profile, branches, admin, chart of accounts
docker compose exec app npx tsx prisma/seed.ts        # demo data (skip if SEED_DEMO_DATA=false)
```

With the reverse proxy and TLS:

```bash
DOMAIN=erp.cgc.example ACME_EMAIL=admin@cgc.example docker compose --profile proxy up -d --build
```

Without Docker (VPS + Node 20):

```bash
npm ci
npx prisma migrate deploy
npx tsx prisma/seed-prod.ts
npx tsx prisma/seed.ts
npm run build
npm start
```

### 2.6 Verify before showing the client

```bash
npm run typecheck
npm run lint
npm run brand:check
```

Then open the app and check, in both Arabic and English:

- browser tab title shows the client's name, not Masar
- sidebar and login screen show the client's name and logo
- accent colour and dark mode look right
- `/manifest.webmanifest` shows the client's name and theme colour
- Settings → Company profile shows the client's details
- a printed invoice and purchase order show the client's header, tax number and currency
- the demo catalogue is the client's, not the template's

---

## 3. What still needs a file, not a config value

These are the parts that cannot be switched from `brand.config.ts`:

| Thing | Why | What to do |
| --- | --- | --- |
| Logo and favicon files | Binary files | Drop them in `public/brand/` and point `brand.logo.src` / `brand.favicon.src` at them. `logo-neutral.svg` is the placeholder. |
| Database column defaults | `defaultTaxRate`, `currency` etc. have Prisma-level defaults (`14.00`, `EGP`) | The seed sets them from branding, so a seeded instance is correct. A client with a different default must change `prisma/schema.prisma` too (one migration). |
| Chart palette in `top-products-chart.tsx` | A few Tailwind colour classes are still hardcoded there | Cosmetic only. Replace `teal-*` with `primary` classes if the client's accent clashes. |
| Brand strings inside `src/messages/*.json` | The JSON bundles are the fallback; the product name is injected at request time | No action needed. If you add a translation key that contains the product name, add its override in `src/branding/messages.ts`. |
| Fonts | Cairo + Inter are imported in the locale layout | Change the font imports in `src/app/[locale]/layout.tsx` if the client has a brand font. |
| Test fixtures | `src/lib/__tests__` and `e2e` use `@masar.local` addresses | Harmless (they never hit a real mailbox). Update them if you want the suite to read cleanly. |

---

## 4. الخلاصة بالعربية

كل ما يختلف بين العملاء موجود في مجلد واحد: `src/branding/`.

1. **انسخ المستودع** لمستودع جديد خاص بالعميل، واجعل المستودع الأصلي باسم `upstream` (هذا ما يجعل تحديثاتك لاحقاً سهلة).
2. **عدّل `src/branding/brand.config.ts`**: الاسم بالعربي والإنجليزي، الشعار، الأيقونة، الألوان، العملة، نسبة الضريبة، بيانات الشركة والفروع. أو انسخ أحد الملفات الجاهزة من `docs/presets/`.
3. **استبدل `src/branding/demo-dataset.ts`** بأصناف العميل وعملائه ومورديه وموظفيه. القالب الفارغ في `docs/presets/demo-template.ts`.
4. **اضبط `.env`**: `APP_SLUG` (نفس `slug`)، `DATABASE_URL`، `AUTH_SECRET`، `CRON_SECRET`، `ADMIN_INITIAL_PASSWORD`، ورابط الموقع.
5. **انشر** عبر Docker: `docker compose up -d --build` ثم شغّل `prisma/seed-prod.ts` و`prisma/seed.ts`.
6. **تحقق**: `npm run typecheck && npm run lint && npm run brand:check`، ثم افتح الموقع وتأكد من الاسم والشعار والألوان والفاتورة المطبوعة.

الشعار والأيقونة ملفات توضع في `public/brand/`. أما نسبة الضريبة الافتراضية على مستوى قاعدة البيانات فتحتاج تعديلاً في `prisma/schema.prisma` إذا اختلفت عن 14%.
