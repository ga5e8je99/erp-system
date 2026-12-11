import { defineRouting } from "next-intl/routing";
import { createNavigation } from "next-intl/navigation";
import { brand } from "@/branding";

// Locales come from the brand config: a client that only wants Arabic sets
// brand.locale.supported to ["ar"] and the English routes stop existing.
export const routing = defineRouting({
  locales: brand.locale.supported,
  defaultLocale: brand.locale.default,
  localePrefix: "always",
});

export type Locale = (typeof routing.locales)[number];

export const { Link, redirect, usePathname, useRouter, getPathname } =
  createNavigation(routing);
