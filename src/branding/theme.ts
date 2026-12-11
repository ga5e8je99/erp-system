import { brand } from "./brand.config";
import type { BrandPalette } from "./types";

function paletteVars(palette: BrandPalette): string {
  return [
    `--primary:${palette.primary}`,
    `--primary-foreground:${palette.primaryForeground}`,
    `--accent:${palette.accent}`,
    `--accent-foreground:${palette.accentForeground}`,
    `--ring:${palette.ring}`,
    `--chart-1:${palette.chart[0]}`,
    `--chart-2:${palette.chart[1]}`,
    `--chart-3:${palette.chart[2]}`,
    `--chart-4:${palette.chart[3]}`,
    `--chart-5:${palette.chart[4]}`,
    `--sidebar-primary:${palette.primary}`,
    `--sidebar-primary-foreground:${palette.primaryForeground}`,
    `--sidebar-accent:${palette.sidebarAccent}`,
    `--sidebar-accent-foreground:${palette.sidebarAccentForeground}`,
    `--sidebar-ring:${palette.ring}`,
  ].join(";");
}

/**
 * CSS that overrides the accent variables in src/app/globals.css with the
 * brand palette. Rendered as a <style> tag by src/app/[locale]/layout.tsx,
 * after the stylesheet, so it wins in both light and dark mode.
 *
 * Neutrals (background, borders, text) stay in globals.css: they are shared
 * design-system values, not brand values.
 */
export function brandThemeCss(): string {
  return `:root{${paletteVars(brand.colors.light)}}.dark{${paletteVars(brand.colors.dark)}}`;
}
