import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { getAdmin } from "../../_services/admin.service";
import { HomeView } from "./_components/home-view";
import type { HeroDefaults } from "./_types/home-form.types";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin.Home");
  return { title: t("title"), robots: { index: false } };
}

export default function HomePage() {
  return (
    <div className="px-4 py-6 md:px-6 md:py-7">
      <Suspense fallback={<Skeleton className="h-192 rounded-xl" />}>
        <Home />
      </Suspense>
    </div>
  );
}

async function Home() {
  const { id } = await getAdmin("home.manage");
  const [ar, en] = await Promise.all([getDefaults("ar"), getDefaults("en")]);
  return <HomeView userId={id} defaults={{ ar, en }} />;
}

// The built-in hero in both languages, the browser only has the texts of one
async function getDefaults(locale: keyof HeroDefaults) {
  const t = await getTranslations({ locale, namespace: "HomePage.hero" });
  return {
    eyebrow: t("eyebrow"),
    title: t("title"),
    description: t("description"),
    imageAlt: t("imageAlt"),
    buttonText: t("orderNow"),
  };
}
