// Tikal demo deployment: keep all demo data in a dedicated Postgres schema on
// the same database server, so nothing can touch the original application data.
export const TIKAL_SCHEMA = "tikal_demo";

export function withSchema(rawUrl) {
  if (!rawUrl) throw new Error("DATABASE_URL is not set");
  const url = new URL(rawUrl);
  url.searchParams.set("schema", TIKAL_SCHEMA);
  return url.toString();
}
