import type { Metadata, Viewport } from "next";
import { Cairo, Inter } from "next/font/google";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, setRequestLocale } from "next-intl/server";
import { Toaster } from "sonner";
import { routing, type Locale } from "@/i18n/routing";
import { AuthSessionProvider } from "@/components/shared/auth-session-provider";
import { ThemeProvider } from "@/components/shared/theme-provider";
import { brandMetadata, brandViewport, brandThemeCss } from "@/branding";
import "@/app/globals.css";

const cairo = Cairo({
  subsets: ["arabic", "latin"],
  variable: "--font-cairo",
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

// Title, description, icons and PWA metadata all come from src/branding.
export const metadata: Metadata = brandMetadata();
export const viewport: Viewport = brandViewport();

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

interface LocaleLayoutProps {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}

export default async function LocaleLayout({
  children,
  params,
}: LocaleLayoutProps) {
  const { locale } = await params;

  if (!routing.locales.includes(locale as Locale)) {
    notFound();
  }

  setRequestLocale(locale);
  const messages = await getMessages();
  const headerList = await headers();
  const nonce = headerList.get("x-nonce") ?? undefined;
  const isArabic = locale === "ar";
  const dir = isArabic ? "rtl" : "ltr";
  const activeFont = isArabic ? cairo : inter;

  return (
    <html
      lang={locale}
      dir={dir}
      className={`${cairo.variable} ${inter.variable}`}
      suppressHydrationWarning
    >
      <body
        className={`${activeFont.className} min-h-screen bg-background text-foreground antialiased`}
      >
        {/* Brand accent colours. Overrides the defaults in globals.css. */}
        <style
          nonce={nonce}
          dangerouslySetInnerHTML={{ __html: brandThemeCss() }}
        />
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
          nonce={nonce}
        >
          <AuthSessionProvider>
            <NextIntlClientProvider messages={messages}>
              {children}
              <Toaster
                position={isArabic ? "bottom-left" : "bottom-right"}
                richColors
                closeButton
              />
            </NextIntlClientProvider>
          </AuthSessionProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
