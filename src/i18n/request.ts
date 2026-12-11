import { getRequestConfig } from "next-intl/server";
import { hasLocale } from "next-intl";
import { routing } from "./routing";
import { applyBrandMessages } from "@/branding/messages";

export default getRequestConfig(async ({ requestLocale }) => {
  let locale = await requestLocale;

  if (!locale || !hasLocale(routing.locales, locale)) {
    locale = routing.defaultLocale;
  }

  const messages = (await import(`@/messages/${locale}.json`)).default;

  return {
    locale,
    // The JSON bundles stay brand-neutral; product names are injected here
    // from src/branding/brand.config.ts.
    messages: applyBrandMessages(messages, locale),
  };
});
