import { cn } from "cn";
import { TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

// Combos have one category. Nothing here makes it by itself
export function ComboCategoryNotice({ isOff }: { isOff: boolean }) {
  const t = useTranslations("Admin.Products.Combo");
  return (
    <Alert variant="warning" role="status" className="max-w-2xl">
      <TriangleAlert aria-hidden="true" />
      <AlertTitle>{t(isOff ? "categoryOffTitle" : "noCategoryTitle")}</AlertTitle>
      <AlertDescription className="flex flex-col items-start gap-3">
        <p>{t(isOff ? "categoryOffText" : "noCategoryText")}</p>
        <Link href="/admin/categories" className={cn(buttonVariants({ variant: "outline" }))}>
          {t("openCategories")}
        </Link>
      </AlertDescription>
    </Alert>
  );
}
