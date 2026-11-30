import "@/lib/env";
import { PrismaClient } from "@prisma/client";

// Tikal demo deployment: pin every connection to the dedicated demo schema so
// this build can never read or write the original application's data, even
// though both share the same database server and credentials.
const TIKAL_SCHEMA = "tikal_demo";

function resolveDatabaseUrl(rawUrl: string | undefined): string | undefined {
  if (!rawUrl) return rawUrl;
  try {
    const url = new URL(rawUrl);
    url.searchParams.set("schema", TIKAL_SCHEMA);
    return url.toString();
  } catch {
    return rawUrl;
  }
}

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    datasourceUrl: resolveDatabaseUrl(process.env.DATABASE_URL),
    log:
      process.env.NODE_ENV === "development"
        ? ["query", "error", "warn"]
        : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = db;
}
