import { brand } from "./brand.config";

/**
 * Filenames for CSV / Excel exports. Prefixed with the brand slug so a user who
 * works with two instances can tell the files apart.
 *
 * brandFile("products")            -> "masar_products"
 * brandFile("import_template","csv") -> "masar_import_template.csv"
 */
export function brandFile(base: string, extension?: string): string {
  const name = `${brand.slug}_${base}`;
  return extension ? `${name}.${extension}` : name;
}
