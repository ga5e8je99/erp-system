import * as React from "react";
import { Building2, Boxes, Layers, Sparkles } from "lucide-react";
import { brand } from "./brand.config";
import type { BrandMarkName } from "./types";

const MARKS: Record<BrandMarkName, React.ElementType> = {
  layers: Layers,
  building: Building2,
  boxes: Boxes,
  sparkles: Sparkles,
};

interface BrandLogoProps {
  /** Pixel size of the square mark. */
  size?: number;
  className?: string;
  /** "mark" for the compact app mark, "hero" for the login panel. */
  variant?: "mark" | "hero";
  /** Alt text locale. */
  locale?: string;
}

/**
 * Renders the client's logo file when brand.logo.src is set, otherwise the
 * configured icon stand-in. Every place that used to draw a hardcoded icon or
 * the wordmark uses this component instead.
 */
export function BrandLogo({ size = 32, className, variant = "mark", locale }: BrandLogoProps) {
  const altLocale = locale === "en" ? "en" : "ar";

  if (brand.logo.src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={brand.logo.src}
        alt={brand.logo.alt[altLocale]}
        width={size}
        height={size}
        className={className}
        style={{ width: size, height: size }}
      />
    );
  }

  const Mark = MARKS[variant === "hero" ? brand.logo.heroMark : brand.logo.mark];
  return <Mark className={className} style={{ width: size, height: size }} aria-hidden="true" />;
}
