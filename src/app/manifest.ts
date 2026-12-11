import type { MetadataRoute } from "next";
import { brandManifest } from "@/branding";

// Product name, colours and icons come from src/branding/brand.config.ts.
export default function manifest(): MetadataRoute.Manifest {
  return brandManifest();
}
