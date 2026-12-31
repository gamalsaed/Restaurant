"use client";

import { cn } from "cn";
import { Check, ChevronLeft } from "lucide-react";
import { useTranslations } from "next-intl";
import { useQueryStates } from "nuqs";
import { useLayoutEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import type { AdminProduct, ProductAction } from "@/shared/_types/admin-products.types";
import { ErrorBox } from "@/shared/components/error-box";
import { useProductFormat } from "../_hooks/use-product-format";
import { useProduct, useProductAction, useSaveProduct } from "../_hooks/use-products";
import type { ProductEditorProps, ProductSave, SavedProductProps } from "../_types/products.types";
import { getPriceSummary, getProblem, getProductHref, getProductsHref, productsUrlParsers } from "../_utils/products.utils";
import { ComboCategoryNotice } from "./combo-category-notice";
import { ProductPriceBadge, ProductStatusBadges } from "./product-badges";
import { ProductForm } from "./product-form";

const doneMessages = { "verify-price": "verified", publish: "published", archive: "archived", reactivate: "reactivated", "keep-off": "keptOff" } as const;

// The form with the focus goes away, so the keyboard continues from here
const focusTitle = (title: HTMLElement | null) => title?.focus();

function SavedProduct({ product, listHref, productHref }: SavedProductProps) {
  const t = useTranslations("Admin.Products.Saved");

  const isPublished = product.status === "PUBLISHED";

  // Published doesn't always mean customers see it
  function getText() {
    if (!isPublished) return t(getPriceSummary(product).range ? "draft" : "draftWithoutPrice");
    if (!product.isAvailable) return t("unavailable");
    return t(product.category.isActive ? "visible" : "categoryOff");
  }

  return (
    <Card className="max-w-xl gap-5 p-6">
      <h2 ref={focusTitle} tabIndex={-1} className="text-xl leading-8 font-bold outline-none md:text-[1.375rem]">
        {t(isPublished ? "publishedTitle" : "title")}
      </h2>
      <Alert variant="success" role="status">
        <Check aria-hidden="true" />
        <AlertTitle>{t("basics")}</AlertTitle>
        <AlertDescription>{getText()}</AlertDescription>
      </Alert>
      <div className="flex flex-wrap gap-3">
        <Link href={listHref} className={cn(buttonVariants())}>
          {t("back")}
        </Link>
        <Link href={productHref} className={cn(buttonVariants({ variant: "outline" }))}>
          {t("open")}
        </Link>
      </div>
    </Card>
  );
}

export function ProductEditor({ userId, currency, productId, combosCategory, isCombo = false }: ProductEditorProps) {
  const t = useTranslations("Admin.Products");
  const { getName } = useProductFormat(currency);
  // The list's filters, they came along in the URL
  const [url] = useQueryStates(productsUrlParsers);

  const opened = useProduct(userId, productId);
  // It was there before and now it isn't, so what we still have is wrong
  const product = opened.error?.cause === 404 ? undefined : opened.data?.data;
  const save = useSaveProduct(userId, product);
  const action = useProductAction(userId, product);

  const [added, setAdded] = useState<AdminProduct>();
  const [visit, setVisit] = useState(0);
  // Next.js keeps this page after the admin leaves it. Coming back should start with an empty form
  useLayoutEffect(
    () => () => {
      setAdded(undefined);
      setVisit((count) => count + 1);
    },
    [],
  );

  const title = useRef<HTMLHeadingElement>(null);
  // A second click can come before the buttons turn off
  const isBusy = useRef(false);
  async function runOnce(request: () => Promise<void>) {
    if (isBusy.current) return;
    isBusy.current = true;
    save.reset();
    action.reset();
    try {
      await request();
    } catch {
      // The form shows it
    } finally {
      isBusy.current = false;
    }
  }

  const saveProduct = (input: ProductSave) =>
    runOnce(async () => {
      const saved = await save.mutateAsync(input);
      if (!product) return setAdded(saved.data);
      toast.success(t(input.isPublishing ? "Actions.published" : "Form.updated"));
      // The button that was pressed is off or gone now, so the keyboard needs another place
      title.current?.focus({ preventScroll: !input.isPublishing });
    });

  const runAction = (name: ProductAction) =>
    runOnce(async () => {
      await action.mutateAsync(name);
      toast.success(t(`Actions.${doneMessages[name]}`));
      // The button they pressed is gone now
      title.current?.focus();
    });

  async function reload() {
    const { isSuccess } = await opened.refetch();
    if (!isSuccess) return;
    save.reset();
    action.reset();
  }

  function renderContent() {
    if (added) {
      return (
        <SavedProduct product={added} listHref={getProductsHref(url)} productHref={getProductHref(added.id, url)} />
      );
    }
    if (productId && !product) {
      if (opened.isPending) return <Skeleton className="h-120 rounded-xl" />;
      const problem = opened.error && getProblem(opened.error);
      const isFinal = problem === "missing" || problem === "invalid" || problem === "noAccess";
      return (
        <div className="flex flex-col items-start gap-4">
          <ErrorBox error={t(`Problems.${isFinal ? (problem === "invalid" ? "missing" : problem) : "load"}`)} />
          {!isFinal && (
            <Button variant="outline" loading={opened.isFetching} onClick={() => opened.refetch()}>
              {t("Problems.retry")}
            </Button>
          )}
        </div>
      );
    }
    if (product?.status === "ARCHIVED") {
      return (
        <Alert role="status">
          <AlertTitle>{t("Problems.archived")}</AlertTitle>
        </Alert>
      );
    }
    if (isCombo && !combosCategory?.isActive) return <ComboCategoryNotice isOff={!!combosCategory} />;
    return (
      <ProductForm
        key={visit}
        product={product}
        userId={userId}
        currency={currency}
        combosCategory={combosCategory}
        isCombo={product ? product.kind === "COMBO" : isCombo}
        listHref={getProductsHref(url)}
        onSave={saveProduct}
        saving={save.isPending ? (save.variables.isPublishing ? "publish" : "save") : undefined}
        onAction={runAction}
        action={action.isPending ? action.variables : undefined}
        error={opened.error ?? save.error ?? action.error}
        onReload={reload}
        isReloading={opened.isFetching}
      />
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 ref={title} tabIndex={-1} className="text-2xl leading-9 font-bold wrap-anywhere outline-none">
            {product
              ? t("Form.editTitle", { name: getName(product) })
              : t(productId ? "Form.editPage" : isCombo ? "Combo.newTitle" : "Form.newTitle")}
          </h1>
          {product ? (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <ProductStatusBadges product={product} />
              <ProductPriceBadge product={product} />
              <span dir="ltr" className="text-[0.8125rem] text-muted-foreground">
                {product.sku}
              </span>
            </div>
          ) : (
            !productId && (
              <p className="text-[0.8125rem] leading-5 text-muted-foreground">{t("Form.newSubtitle")}</p>
            )
          )}
        </div>
        <Link href={getProductsHref(url)} className={cn(buttonVariants({ variant: "outline" }))}>
          <ChevronLeft aria-hidden="true" className="ltr:order-first" />
          {t("Form.back")}
        </Link>
      </div>
      {renderContent()}
    </div>
  );
}
