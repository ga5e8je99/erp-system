import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import {
  brand,
  brandCurrencySymbol,
  brandDocumentFallbacks,
  brandFile,
  brandManifest,
  brandMetadata,
  brandProductName,
  brandThemeCss,
  applyBrandMessages,
  demoDataset,
} from "@/branding";
import { cgcBrand } from "../../../docs/presets/cgc.brand";
import { aymanBrand } from "../../../docs/presets/ayman.brand";
import type { BrandConfig } from "@/branding/types";

const HEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

function collectFiles(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collectFiles(full, out);
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

describe("brand config", () => {
  it("names the product in every supported locale", () => {
    for (const locale of brand.locale.supported) {
      expect(brand.name[locale].trim().length).toBeGreaterThan(0);
      expect(brand.shortName[locale].trim().length).toBeGreaterThan(0);
      expect(brand.description[locale].trim().length).toBeGreaterThan(0);
      expect(brand.company.name[locale].trim().length).toBeGreaterThan(0);
      expect(brand.company.address[locale].trim().length).toBeGreaterThan(0);
    }
  });

  it("uses valid hex for browser chrome colours", () => {
    expect(brand.colors.themeColor).toMatch(HEX);
    expect(brand.colors.splashBackground).toMatch(HEX);
  });

  it("defines a complete palette for both light and dark mode", () => {
    for (const mode of [brand.colors.light, brand.colors.dark]) {
      expect(mode.primary).toBeTruthy();
      expect(mode.primaryForeground).toBeTruthy();
      expect(mode.accent).toBeTruthy();
      expect(mode.ring).toBeTruthy();
      expect(mode.chart).toHaveLength(5);
    }
  });

  it("has sane locale, currency and tax defaults", () => {
    expect(brand.locale.currency).toMatch(/^[A-Z]{3}$/);
    expect(brand.locale.defaultTaxRate).toBeGreaterThanOrEqual(0);
    expect(brand.locale.defaultTaxRate).toBeLessThanOrEqual(100);
    expect(brand.locale.supported).toContain(brand.locale.default);
    expect(brand.locale.currencySymbol[brand.locale.default]).toBeTruthy();
    expect(brand.locale.taxLabel[brand.locale.default]).toBeTruthy();
  });

  it("gives every branch a code and exactly one default", () => {
    const codes = brand.company.branches.map((b) => b.code);
    expect(new Set(codes).size).toBe(codes.length);
    expect(brand.company.branches.filter((b) => b.isDefault)).toHaveLength(1);
  });

  it("keeps demo accounts on the demo email domain", () => {
    expect(brand.demo.adminEmail.endsWith(`@${brand.demo.emailDomain}`)).toBe(true);
    expect(brand.demo.demoEmail.endsWith(`@${brand.demo.emailDomain}`)).toBe(true);
    expect(brand.demo.demoPassword.length).toBeGreaterThanOrEqual(8);
  });
});

describe("brand derived output", () => {
  it("puts the product name in page titles", () => {
    const meta = brandMetadata();
    const title = meta.title as { default: string; template: string };
    expect(title.default).toContain(brand.name.en);
    expect(title.template).toContain(brand.shortName.en);
    expect(meta.description).toBe(brand.description.en);
  });

  it("points the favicon and manifest at brand assets", () => {
    const meta = brandMetadata();
    const icons = meta.icons as { icon: Array<{ url: string }> };
    expect(icons.icon[0].url).toBe(brand.favicon.src);

    const manifest = brandManifest();
    expect(manifest.name).toContain(brand.name.en);
    expect(manifest.short_name).toBe(brand.shortName.en);
    expect(manifest.theme_color).toBe(brand.colors.themeColor);
    expect(manifest.background_color).toBe(brand.colors.splashBackground);
    expect(manifest.icons?.length).toBe(brand.manifestIcons.length);
  });

  it("renders the palette into CSS for both modes", () => {
    const css = brandThemeCss();
    expect(css).toContain(":root{");
    expect(css).toContain(".dark{");
    expect(css).toContain(`--primary:${brand.colors.light.primary}`);
    expect(css).toContain(`--primary:${brand.colors.dark.primary}`);
    expect(css).toContain(`--chart-5:${brand.colors.light.chart[4]}`);
  });

  it("overrides product names in translations", () => {
    const messages = {
      common: { appName: "Default ERP", welcome: "Welcome", description: "desc" },
      search: { placeholder: "Search..." },
      designSystem: { description: "gallery" },
      untouched: { keep: "me" },
    };
    const ar = applyBrandMessages(messages, "ar");
    expect((ar.common as Record<string, string>).appName).toBe(brand.name.ar);
    expect((ar.search as Record<string, string>).placeholder).toContain(brand.shortName.ar);
    expect((ar.untouched as Record<string, string>).keep).toBe("me");
    // the input bundle must not be mutated
    expect(messages.common.appName).toBe("Default ERP");
  });

  it("prefixes export filenames with the slug", () => {
    expect(brandFile("products")).toBe(`${brand.slug}_products`);
    expect(brandFile("template", "csv")).toBe(`${brand.slug}_template.csv`);
  });

  it("falls back to brand company details on documents", () => {
    const doc = brandDocumentFallbacks("ar");
    expect(doc.companyName).toBe(brand.company.name.ar);
    expect(doc.currency).toBe(brandCurrencySymbol("ar"));
    expect(doc.taxLabel).toBe(brand.locale.taxLabel.ar);
    expect(brandProductName("en")).toBe(brand.name.en);
  });
});

describe("demo dataset", () => {
  it("only references categories that exist", () => {
    const categories = new Set(demoDataset.categories.map((c) => c.name));
    for (const product of demoDataset.products) {
      expect(categories.has(product.category)).toBe(true);
    }
  });

  it("has unique codes and at least one of each record type", () => {
    for (const list of [demoDataset.products.map((p) => p.sku), demoDataset.customers.map((c) => c.code), demoDataset.suppliers.map((s) => s.code), demoDataset.employees.map((e) => e.code)]) {
      expect(new Set(list).size).toBe(list.length);
      expect(list.length).toBeGreaterThan(0);
    }
  });

  it("uses department and position codes that the seed creates", () => {
    const departments = new Set(["MGMT", "FIN", "SALES", "LOG"]);
    const positions = new Set(["GM", "FM", "ACC", "SM", "REP", "WH_MGR", "WH_KPR", "LOG_SUP"]);
    for (const employee of demoDataset.employees) {
      expect(departments.has(employee.department)).toBe(true);
      expect(positions.has(employee.position)).toBe(true);
      expect(employee.emailLocal.length).toBeGreaterThan(0);
    }
  });
});

describe("client presets", () => {
  const presets: Array<[string, BrandConfig]> = [
    ["cgc", cgcBrand],
    ["ayman", aymanBrand],
  ];

  it.each(presets)("%s preset is complete enough to deploy", (slug, preset) => {
    expect(preset.slug).toBe(slug);
    expect(preset.name.ar.trim().length).toBeGreaterThan(0);
    expect(preset.name.en.trim().length).toBeGreaterThan(0);
    expect(preset.colors.themeColor).toMatch(HEX);
    expect(preset.colors.light.chart).toHaveLength(5);
    expect(preset.locale.currency).toMatch(/^[A-Z]{3}$/);
    expect(preset.company.branches.filter((b) => b.isDefault)).toHaveLength(1);
    expect(preset.demo.adminEmail.endsWith(`@${preset.demo.emailDomain}`)).toBe(true);
    // placeholders point at the neutral logo, not at Masar's assets
    expect(preset.logo.src).toBe("/brand/logo-neutral.svg");
  });
});

describe("no hardcoded brand strings", () => {
  // Allowed to mention the brand: the branding layer itself, the neutral
  // translation bundles, tests, and the build/deploy files that need a default slug.
  const allowed = [
    path.join("src", "branding"),
    path.join("src", "messages"),
    path.join("src", "lib", "__tests__"),
    path.join("e2e"),
    "messages",
  ];

  it("does not leak the product name into app or seed code", () => {
    const roots = [path.join(process.cwd(), "src"), path.join(process.cwd(), "prisma")];
    const offenders: string[] = [];

    for (const root of roots) {
      for (const file of collectFiles(root)) {
        const rel = path.relative(process.cwd(), file);
        if (allowed.some((prefix) => rel.startsWith(prefix))) continue;
        const text = fs.readFileSync(file, "utf-8");
        // "المسار" (the path) is ordinary Arabic; only the bare brand word counts.
        if (/(^|[^A-Za-z])masar/i.test(text) || /(^|[^\u0621-\u064A])مسار/.test(text)) {
          offenders.push(rel);
        }
      }
    }

    expect(offenders, `These files still hardcode the brand: ${offenders.join(", ")}`).toEqual([]);
  });
});
