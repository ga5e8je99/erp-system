import type { Metadata, MetadataRoute, Viewport } from "next";
import { brand } from "./brand.config";
import type { BrandLocale } from "./types";

/**
 * Title used when a page does not set its own. When both languages carry the
 * same product name we show it once instead of "X - X".
 */
export function brandTitle(): string {
  const { en, ar } = brand.name;
  return en === ar ? en : `${en} - ${ar}`;
}

/** Suffix appended to every page title by the Next.js title template. */
export function brandTitleTemplate(): string {
  return `%s | ${brand.shortName.en}`;
}

export function brandMetadata(): Metadata {
  const iconType = brand.favicon.type;
  const appleIcon = brand.manifestIcons[0]?.src ?? brand.favicon.src;

  return {
    title: {
      default: brandTitle(),
      template: brandTitleTemplate(),
    },
    description: brand.description.en,
    applicationName: brand.shortName.en,
    appleWebApp: {
      capable: true,
      statusBarStyle: "black-translucent",
      title: brand.shortName.en,
    },
    icons: {
      icon: [{ url: brand.favicon.src, type: iconType }],
      shortcut: [{ url: brand.favicon.src, type: iconType }],
      apple: [{ url: appleIcon }],
    },
  };
}

export function brandViewport(): Viewport {
  return {
    themeColor: brand.colors.themeColor,
    width: "device-width",
    initialScale: 1,
  };
}

export function brandManifest(): MetadataRoute.Manifest {
  return {
    name: `${brand.name.en} | ${brand.name.ar}`,
    short_name: brand.shortName.en,
    description: brand.description.ar,
    start_url: "/",
    display: "standalone",
    background_color: brand.colors.splashBackground,
    theme_color: brand.colors.themeColor,
    orientation: "any",
    icons: brand.manifestIcons,
  };
}

/** Locale-aware product name for server components and document templates. */
export function brandNameFor(locale: string): string {
  return brand.name[(locale === "en" ? "en" : "ar") as BrandLocale];
}
