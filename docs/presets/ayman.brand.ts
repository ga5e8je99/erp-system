/**
 * PLACEHOLDER brand for Ayman's company — values invented for the split, to be
 * replaced once he sends the real name, logo, colours and tax details.
 *
 * How to use: copy this file's `aymanBrand` object into src/branding/brand.config.ts
 * (replacing the `brand` object), then replace src/branding/demo-dataset.ts with
 * their catalogue. See docs/WHITE-LABEL.md.
 *
 * This file is type-checked, so it cannot drift from the BrandConfig contract.
 */
import type { BrandConfig } from "../../src/branding/types";

export const aymanBrand: BrandConfig = {
  slug: "ayman",
  version: "1.0.0",

  name: { en: "Ayman ERP", ar: "أيمن لإدارة الموارد" },
  shortName: { en: "Ayman", ar: "أيمن" },
  tagline: { en: "Business Management", ar: "إدارة الأعمال" },
  description: {
    en: "Enterprise resource planning for Ayman Group.",
    ar: "نظام متكامل لإدارة موارد المجموعة.",
  },
  welcome: { en: "Welcome to Ayman ERP", ar: "مرحباً بك في نظام أيمن" },

  logo: {
    src: "/brand/logo-neutral.svg",
    alt: { en: "Company logo", ar: "شعار الشركة" },
    width: 32,
    height: 32,
    mark: "boxes",
    heroMark: "building",
  },
  favicon: { src: "/brand/logo-neutral.svg", type: "image/svg+xml" },
  manifestIcons: [
    { src: "/brand/icon-192.png", sizes: "192x192", type: "image/png" },
    { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png" },
    { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
  ],

  colors: {
    light: {
      primary: "#7C2D12",
      primaryForeground: "#FFFFFF",
      accent: "#FDF2EC",
      accentForeground: "#7C2D12",
      ring: "#7C2D12",
      sidebarAccent: "#F6E6DC",
      sidebarAccentForeground: "#7C2D12",
      chart: ["#7C2D12", "#0F766E", "#1E3A8A", "#B45309", "#4D7C0F"],
    },
    dark: {
      primary: "#FDBA74",
      primaryForeground: "#1A0F09",
      accent: "#2A1A12",
      accentForeground: "#FDBA74",
      ring: "#FDBA74",
      sidebarAccent: "#241710",
      sidebarAccentForeground: "#FDBA74",
      chart: ["#FDBA74", "#5EEAD4", "#93B4FF", "#FBBF24", "#A3E635"],
    },
    themeColor: "#7C2D12",
    splashBackground: "#1A0F09",
  },

  locale: {
    default: "ar",
    supported: ["ar", "en"],
    // Confirm with the client before the first invoice is issued.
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
    fromName: { ar: "أيمن", en: "Ayman" },
    fromAddress: "no-reply@ayman.example",
    replyTo: "info@ayman.example",
  },

  demo: {
    emailDomain: "ayman.local",
    adminEmail: "admin@ayman.local",
    demoEmail: "demo@ayman.local",
    demoPassword: "AymanDemo2026",
    seedByDefault: false,
  },

  company: {
    name: { en: "Ayman Group", ar: "مجموعة أيمن" },
    taxNumber: null,
    commercialRegister: null,
    address: { en: "Cairo, Egypt", ar: "القاهرة، مصر" },
    phone: null,
    email: null,
    website: null,
    logoUrl: null,
    invoiceFooter: null,
    branches: [
      {
        code: "WH-MAIN",
        name: { en: "Main Branch", ar: "الفرع الرئيسي" },
        address: { en: "Cairo, Egypt", ar: "القاهرة، مصر" },
        isDefault: true,
      },
    ],
  },
};
