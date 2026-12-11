/**
 * PLACEHOLDER brand for CGC — values invented for the split, to be replaced
 * once the client sends their real name, logo, colours and tax details.
 *
 * How to use: copy this file's `cgcBrand` object into src/branding/brand.config.ts
 * (replacing the `brand` object), then replace src/branding/demo-dataset.ts with
 * their catalogue. See docs/WHITE-LABEL.md.
 *
 * This file is type-checked, so it cannot drift from the BrandConfig contract.
 */
import type { BrandConfig } from "../../src/branding/types";

export const cgcBrand: BrandConfig = {
  slug: "cgc",
  version: "1.0.0",

  name: { en: "CGC ERP", ar: "CGC لإدارة الموارد" },
  shortName: { en: "CGC", ar: "CGC" },
  tagline: { en: "Business Management", ar: "إدارة الأعمال" },
  description: {
    en: "Enterprise resource planning for CGC.",
    ar: "نظام متكامل لإدارة موارد الشركة.",
  },
  welcome: { en: "Welcome to CGC ERP", ar: "مرحباً بك في نظام CGC" },

  logo: {
    src: "/brand/logo-neutral.svg",
    alt: { en: "CGC logo", ar: "شعار CGC" },
    width: 32,
    height: 32,
    mark: "building",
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
      primary: "#1E3A8A",
      primaryForeground: "#FFFFFF",
      accent: "#EFF3FF",
      accentForeground: "#1E3A8A",
      ring: "#1E3A8A",
      sidebarAccent: "#E2E8F7",
      sidebarAccentForeground: "#1E3A8A",
      chart: ["#1E3A8A", "#0F766E", "#B45309", "#7C3AED", "#BE123C"],
    },
    dark: {
      primary: "#93B4FF",
      primaryForeground: "#0B1220",
      accent: "#1B2540",
      accentForeground: "#BFD2FF",
      ring: "#93B4FF",
      sidebarAccent: "#182238",
      sidebarAccentForeground: "#BFD2FF",
      chart: ["#93B4FF", "#5EEAD4", "#FBBF24", "#C4B5FD", "#FB7185"],
    },
    themeColor: "#1E3A8A",
    splashBackground: "#0B1220",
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
    fromName: { ar: "CGC", en: "CGC" },
    fromAddress: "no-reply@cgc.example",
    replyTo: "info@cgc.example",
  },

  demo: {
    emailDomain: "cgc.local",
    adminEmail: "admin@cgc.local",
    demoEmail: "demo@cgc.local",
    demoPassword: "CgcDemo2026",
    seedByDefault: false,
  },

  company: {
    name: { en: "CGC", ar: "CGC" },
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
