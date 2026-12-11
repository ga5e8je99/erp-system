/**
 * Types for the white-label branding layer.
 *
 * Every client deployment (Masar, CGC, Ayman, ...) is described by one
 * `BrandConfig` object. Nothing in the UI, the seeds, the manifest or the
 * document templates should name the product directly; they all read from here.
 */

/** Locales the product ships with. Adding a locale is a separate job (messages files). */
export type BrandLocale = "ar" | "en";

/** A string that exists in every supported locale. */
export type LocalizedText = Record<BrandLocale, string>;

/** Icon stand-ins used when the client has not supplied a logo file yet. */
export type BrandMarkName = "layers" | "building" | "boxes" | "sparkles";

export interface BrandPalette {
  /** Accent used by buttons, active nav items, links, focus rings. Any CSS colour. */
  primary: string;
  /** Text/icon colour drawn on top of `primary`. */
  primaryForeground: string;
  /** Soft tinted background (selected rows, hover states). */
  accent: string;
  /** Text colour on top of `accent`. */
  accentForeground: string;
  /** Focus ring colour. Usually the same as `primary`. */
  ring: string;
  /** Sidebar tint behind the selected item. */
  sidebarAccent: string;
  /** Sidebar text colour of the selected item. */
  sidebarAccentForeground: string;
  /** Five chart series colours, in order. */
  chart: [string, string, string, string, string];
}

export interface BrandLogo {
  /** Path under /public, e.g. "/brand/logo.svg". `null` renders the icon stand-in. */
  src: string | null;
  alt: LocalizedText;
  /** Square size in pixels used by the app chrome. */
  width: number;
  height: number;
  /** Icon used when `src` is null, for the compact app mark (sidebar, top bar). */
  mark: BrandMarkName;
  /** Icon used when `src` is null, for the large login/hero panel. */
  heroMark: BrandMarkName;
}

export interface BrandBranch {
  /** Stable code. The branch with `isDefault: true` is the default warehouse. */
  code: string;
  name: LocalizedText;
  address: LocalizedText;
  isDefault?: boolean;
}

/** Everything a demo needs in order to look like the client's own business. */
export interface BrandCompanyProfile {
  name: LocalizedText;
  taxNumber: string | null;
  commercialRegister: string | null;
  address: LocalizedText;
  phone: string | null;
  email: string | null;
  website: string | null;
  /** Path under /public for the logo printed on invoices, POs and payslips. */
  logoUrl: string | null;
  /** Optional line printed at the bottom of every document. */
  invoiceFooter: LocalizedText | null;
  /** Seeded as warehouses (the schema models branches as warehouses). */
  branches: BrandBranch[];
}

export interface BrandConfig {
  /** Short lowercase key. Used for database names, export filenames, log app name. */
  slug: string;
  version: string;
  /** Full product name, e.g. "Masar ERP". */
  name: LocalizedText;
  /** Name for tight spaces: PWA short_name, sidebar, browser tab suffix. */
  shortName: LocalizedText;
  /** One line under the logo. */
  tagline: LocalizedText;
  /** Meta description / login footer sentence. */
  description: LocalizedText;
  /** Greeting shown on the login screen. */
  welcome: LocalizedText;
  logo: BrandLogo;
  favicon: { src: string; type: string };
  /** Icons listed in the web app manifest. Replace the files in /public/brand. */
  manifestIcons: Array<{
    src: string;
    sizes: string;
    type: string;
    purpose?: "any" | "maskable" | "monochrome";
  }>;
  colors: {
    light: BrandPalette;
    dark: BrandPalette;
    /** Browser chrome / PWA theme colour. Hex. */
    themeColor: string;
    /** PWA splash background. Hex. */
    splashBackground: string;
  };
  locale: {
    /** Locale the app opens in. */
    default: BrandLocale;
    supported: BrandLocale[];
    /** ISO 4217 code stored on company settings and used as the money default. */
    currency: string;
    /** How the currency is written next to amounts. */
    currencySymbol: LocalizedText;
    /** Intl locale used for number and date formatting. */
    numberLocale: LocalizedText;
    /** IANA timezone of the client's books. */
    timezone: string;
    /** What the sales tax is called in this country. */
    taxLabel: LocalizedText;
    /** Default tax rate applied to new products and invoices, in percent. */
    defaultTaxRate: number;
    /** 1 = January. */
    fiscalYearStart: number;
    decimalPlaces: number;
    useArabicIndicDigits: boolean;
  };
  email: {
    /** Sender name on system email (notifications, password resets). */
    fromName: LocalizedText;
    fromAddress: string;
    replyTo: string;
  };
  demo: {
    /** Internal email domain for seeded users, e.g. "masar.local". */
    emailDomain: string;
    adminEmail: string;
    /** Public read-only demo account shown on the login screen. */
    demoEmail: string;
    demoPassword: string;
    /** Whether `db:seed` seeds demo data when SEED_DEMO_DATA is unset. */
    seedByDefault: boolean;
  };
  company: BrandCompanyProfile;
}
