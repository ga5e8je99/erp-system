import { getRequestConfig } from "next-intl/server";
import { hasLocale } from "next-intl";
import { routing } from "./routing";
import { applyBrandMessages } from "@/branding/messages";

export default getRequestConfig(async ({ requestLocale }) => {
  let locale = await requestLocale;

  if (!locale || !hasLocale(routing.locales, locale)) {
    locale = routing.defaultLocale;
  }

  // NOTE: this reads src/messages/*.json. The root messages/*.json is a second
  // copy read by src/lib/__tests__/i18n-keys.test.ts. Edit both when changing a
  // label, or the app and the test will disagree. See docs/WHITE-LABEL.md.
  const messages = (await import(`@/messages/${locale}.json`)).default;

  return {
    locale,
    // The JSON bundles stay brand-neutral; product names are injected here
    // from src/branding/brand.config.ts.
    messages: applyBrandMessages(messages, locale),
  };
});
