/**
 * ACTIVE BRAND — the only file that has to change to turn this codebase into
 * another client's product.
 *
 * Everything below is read by the app at build time:
 *   - page titles, manifest, favicon, theme colour        -> src/branding/metadata.ts
 *   - accent colours, sidebar highlight, charts           -> src/branding/theme.ts
 *   - product name inside translations                    -> src/branding/messages.ts
 *   - invoice / PO / payslip headers and fallbacks        -> src/branding/index.ts
 *   - export filenames, log app name, database defaults   -> src/branding/index.ts
 *   - seeded company profile, branches, demo users        -> prisma/seed*.ts
 *
 * To cut a new client instance: copy a preset from docs/presets/ over this
 * file's `brand` object (or edit the values in place) and replace
 * src/branding/demo-dataset.ts with their catalogue. Nothing else.
 *
 * See docs/WHITE-LABEL.md for the full procedure.
 */
import type { BrandConfig } from "./types";

export const brand: BrandConfig = {
  slug: "masar",
  version: "1.0.0",

  name: {
    en: "Masar ERP",
    ar: "مسار لإدارة الموارد",
  },
  shortName: {
    en: "Masar ERP",
    ar: "مسار",
  },
  tagline: {
    en: "Trading & Distribution ERP",
    ar: "نظام إدارة التجارة والتوزيع",
  },
  description: {
    en: "Enterprise Resource Planning for Trading & Distribution",
    ar: "نظام متكامل لإدارة التجارة والتوزيع والمخازن والمبيعات والحسابات.",
  },
  welcome: {
    en: "Welcome to Masar ERP",
    ar: "مرحباً بك في نظام مسار لإدارة الموارد (ERP)",
  },

  logo: {
    // No logo file supplied yet: the app draws the icon stand-in below.
    src: null,
    alt: { en: "Masar ERP logo", ar: "شعار مسار" },
    width: 32,
    height: 32,
    mark: "layers",
    heroMark: "building",
  },
  favicon: {
    src: "/brand/favicon.ico",
    type: "image/x-icon",
  },
  manifestIcons: [
    { src: "/brand/icon-192.png", sizes: "192x192", type: "image/png" },
    { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png" },
    {
      src: "/brand/icon-512.png",
      sizes: "512x512",
      type: "image/png",
      purpose: "maskable",
    },
  ],

  colors: {
    // Light values are the current Masar teal (oklch(0.484 0.106 189.5) = #0F766E).
    light: {
      primary: "oklch(0.484 0.106 189.5)",
      primaryForeground: "oklch(0.99 0 0)",
      accent: "oklch(0.96 0.008 190)",
      accentForeground: "oklch(0.484 0.106 189.5)",
      ring: "oklch(0.484 0.106 189.5)",
      sidebarAccent: "oklch(0.94 0.012 190)",
      sidebarAccentForeground: "oklch(0.484 0.106 189.5)",
      chart: [
        "oklch(0.484 0.106 189.5)",
        "oklch(0.60 0.17 145)",
        "oklch(0.60 0.16 235)",
        "oklch(0.72 0.16 75)",
        "oklch(0.57 0.22 27)",
      ],
    },
    dark: {
      primary: "oklch(0.68 0.13 186)",
      primaryForeground: "oklch(0.12 0.02 240)",
      accent: "oklch(0.24 0.02 190)",
      accentForeground: "oklch(0.78 0.11 186)",
      ring: "oklch(0.68 0.13 186)",
      sidebarAccent: "oklch(0.22 0.02 190)",
      sidebarAccentForeground: "oklch(0.78 0.11 186)",
      chart: [
        "oklch(0.68 0.13 186)",
        "oklch(0.68 0.18 150)",
        "oklch(0.68 0.15 235)",
        "oklch(0.75 0.16 75)",
        "oklch(0.65 0.22 25)",
      ],
    },
    themeColor: "#0F766E",
    splashBackground: "#061a24",
  },

  locale: {
    default: "ar",
    supported: ["ar", "en"],
    currency: "EGP",
    currencySymbol: { ar: "ج.م", en: "EGP" },
    numberLocale: { ar: "ar-EG", en: "en-EG" },
    timezone: "Africa/Cairo",
    taxLabel: { ar: "ضريبة القيمة المضافة", en: "VAT" },
    defaultTaxRate: 14,
    fiscalYearStart: 1,
    decimalPlaces: 2,
    useArabicIndicDigits: false,
  },

  email: {
    fromName: { ar: "مسار لإدارة الموارد", en: "Masar ERP" },
    fromAddress: "no-reply@masar-erp.com",
    replyTo: "info@masar-erp.com",
  },

  demo: {
    emailDomain: "masar.local",
    adminEmail: "admin@masar.local",
    demoEmail: "demo@masar.local",
    demoPassword: "MasarDemo2026",
    seedByDefault: false,
  },

  company: {
    name: {
      en: "Masar Trading & Distribution Co.",
      ar: "شركة مسار للتجارة والتوزيع ذ.م.م",
    },
    taxNumber: "300123456789",
    commercialRegister: "1010123456",
    address: {
      en: "Industrial Zone, Cairo, Egypt",
      ar: "المنطقة الصناعية، القاهرة، مصر",
    },
    phone: "+20 2 2345 6789",
    email: "info@masar-erp.local",
    website: "https://masar-erp.com",
    logoUrl: null,
    invoiceFooter: {
      en: "Thank you for your business.",
      ar: "شكراً لتعاملكم معنا.",
    },
    branches: [
      {
        code: "WH-MAIN",
        name: {
          en: "Central Warehouse",
          ar: "المخزن الرئيسي (Central Warehouse)",
        },
        address: {
          en: "Warehouse A - Central Logistics Zone",
          ar: "مستودع أ - المنطقة اللوجستية المركزية",
        },
        isDefault: true,
      },
      {
        code: "WH-CAI-2",
        name: { en: "Nasr City Branch", ar: "فرع مدينة نصر" },
        address: { en: "Nasr City, Cairo", ar: "مدينة نصر، القاهرة" },
      },
      {
        code: "WH-ALX",
        name: { en: "Alexandria Branch", ar: "فرع الإسكندرية" },
        address: { en: "Smouha, Alexandria", ar: "سموحة، الإسكندرية" },
      },
    ],
  },
};

export type { BrandConfig };
