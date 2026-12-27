import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Cairo, Geist_Mono, Inter } from "next/font/google";
import { locale } from "next/root-params";
import { routing } from "@/i18n/routing";
import { ServiceWorker } from "@/shared/components/service-worker";
import { Providers } from "@/shared/providers/providers";
import "../globals.css";

// Both fill --font-sans, the page's locale picks which one is used
const cairo = Cairo({
  variable: "--font-sans",
  subsets: ["arabic", "latin"],
});

const inter = Inter({
  variable: "--font-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata");

  return { title: t("title"), description: t("description") };
}

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export default async function RootLayout({
  children,
}: LayoutProps<"/[locale]">) {
  const currentLocale = await locale();
  const font = currentLocale === "ar" ? cairo : inter;
  const dir = currentLocale === "ar" ? "rtl" : "ltr";

  return (
    <html
      lang={currentLocale}
      dir={dir}
      className={`${font.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body>
        <Providers dir={dir}>{children}</Providers>
        <ServiceWorker />
      </body>
    </html>
  );
}
