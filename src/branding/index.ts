/**
 * Public entry point of the branding layer.
 *
 * UI code should import from "@/branding" and never hardcode a product name,
 * company name, currency symbol, colour or export filename.
 */
import { brand } from "./brand.config";
import type { BrandLocale } from "./types";

export { brand };
export type {
  BrandConfig,
  BrandLocale,
  BrandPalette,
  BrandLogo,
  BrandCompanyProfile,
  BrandBranch,
  LocalizedText,
} from "./types";

export { brandTitle, brandTitleTemplate, brandMetadata, brandViewport, brandManifest, brandNameFor } from "./metadata";
export { brandThemeCss } from "./theme";
export { brandFile } from "./files";
export { applyBrandMessages } from "./messages";
export { demoDataset } from "./demo-dataset";
export type {
  DemoCategory,
  DemoCustomer,
  DemoDataset,
  DemoEmployee,
  DemoProduct,
  DemoSupplier,
} from "./demo-dataset";

function asLocale(locale: string | undefined): BrandLocale {
  return locale === "en" ? "en" : "ar";
}

/** Product name in the given locale ("Masar ERP" / "مسار لإدارة الموارد"). */
export function brandProductName(locale?: string): string {
  return brand.name[asLocale(locale)];
}

/** Company name in the given locale, as printed on documents. */
export function brandCompanyName(locale?: string): string {
  return brand.company.name[asLocale(locale)];
}

/** Currency symbol in the given locale ("ج.م" / "EGP"). */
export function brandCurrencySymbol(locale?: string): string {
  return brand.locale.currencySymbol[asLocale(locale)];
}

/** What the sales tax is called in the given locale. */
export function brandTaxLabel(locale?: string): string {
  return brand.locale.taxLabel[asLocale(locale)];
}

/** Intl locale for number and date formatting. */
export function brandNumberLocale(locale?: string): string {
  return brand.locale.numberLocale[asLocale(locale)];
}

/** Email sender identity for system notifications. */
export function brandEmailSender(locale?: string): { name: string; address: string; replyTo: string } {
  return {
    name: brand.email.fromName[asLocale(locale)],
    address: brand.email.fromAddress,
    replyTo: brand.email.replyTo,
  };
}

/** The public read-only demo account shown on the login screen. */
export function brandDemoCredentials(): { email: string; password: string } {
  return { email: brand.demo.demoEmail, password: brand.demo.demoPassword };
}

/**
 * Company header values printed on invoices, purchase orders and payslips.
 * Document templates fall back to these when company settings are not loaded.
 */
export function brandDocumentFallbacks(locale?: string) {
  const l = asLocale(locale);
  return {
    companyName: brand.company.name[l],
    taxNumber: brand.company.taxNumber ?? "",
    address: brand.company.address[l],
    phone: brand.company.phone ?? "",
    email: brand.company.email ?? "",
    website: brand.company.website ?? "",
    logoUrl: brand.company.logoUrl,
    currency: brand.locale.currencySymbol[l],
    taxLabel: brand.locale.taxLabel[l],
    footer: brand.company.invoiceFooter?.[l] ?? "",
  };
}
