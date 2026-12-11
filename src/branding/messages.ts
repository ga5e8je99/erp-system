import { brand } from "./brand.config";
import type { BrandLocale, LocalizedText } from "./types";

/**
 * Translation overrides derived from the brand config.
 *
 * The JSON files in src/messages keep neutral defaults. Anything that names the
 * product is replaced here at request time, so changing brand.config.ts renames
 * the product everywhere without editing 2000 translation keys.
 *
 * If you add a translation key that contains the product name, add its override
 * to `brandOverrides` below instead of writing the name into the JSON.
 */

type Messages = Record<string, unknown>;

function pick(text: LocalizedText, locale: BrandLocale): string {
  return text[locale];
}

function brandOverrides(locale: BrandLocale): Messages {
  const name = pick(brand.name, locale);
  const shortName = pick(brand.shortName, locale);

  return {
    common: {
      appName: name,
      welcome: pick(brand.welcome, locale),
      description: pick(brand.description, locale),
    },
    search: {
      placeholder:
        locale === "ar"
          ? `بحث سريع في ${shortName} (Ctrl+K)...`
          : `Quick search in ${shortName} (Ctrl+K)...`,
    },
    designSystem: {
      description:
        locale === "ar"
          ? `دليل المكونات المشتركة، الرموز اللونية، أدوات الإدخال والشبكات التفاعلية لنظام ${shortName}.`
          : `Component gallery, color tokens, layout primitives, and interactive widgets for ${name}.`,
    },
  };
}

function merge(base: Messages, override: Messages): Messages {
  const out: Messages = { ...base };
  for (const [key, value] of Object.entries(override)) {
    const current = out[key];
    if (
      value &&
      typeof value === "object" &&
      !Array.isArray(value) &&
      current &&
      typeof current === "object" &&
      !Array.isArray(current)
    ) {
      out[key] = merge(current as Messages, value as Messages);
    } else {
      out[key] = value;
    }
  }
  return out;
}

/** Applies the brand strings on top of a locale's message bundle. */
export function applyBrandMessages(messages: Messages, locale: string): Messages {
  const resolved: BrandLocale = locale === "en" ? "en" : "ar";
  return merge(messages, brandOverrides(resolved));
}
