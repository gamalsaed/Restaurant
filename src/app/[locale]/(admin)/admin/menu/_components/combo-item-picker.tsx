import { Plus, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useRef, useState } from "react";
import { maxSearchLength } from "@/features/admin-orders/_schemas/admin-orders.schema";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import type { AdminProduct } from "@/shared/_types/admin-products.types";
import { getComponentProblem, getCurrentPrice, maxComboLines } from "@/shared/_utils/combo.utils";
import { DataTablePagination } from "@/shared/components/data-table/data-table-pagination";
import { useProductFormat } from "../_hooks/use-product-format";
import { useProducts } from "../_hooks/use-products";
import type { ComboItemPickerProps } from "../_types/products.types";
import { parseSearch, toProductsQuery } from "../_utils/products.utils";

const searchDelay = 400;
// Waiting doesn't help with these, so even a draft can't have them
const impossible = ["NOT_ALLOWED", "ARCHIVED", "CHOICE_GONE"];

// Every product of the menu. What can't be added is here too, with the reason
export function ComboItemPicker({ value, onAdd, comboId, isPublished, userId, currency, onClose }: ComboItemPickerProps) {
  const t = useTranslations("Admin.Products.Combo");
  const { getName, formatPrice } = useProductFormat(currency);
  const id = useId();
  const [text, setText] = useState("");
  const [search, setSearch] = useState<string>();
  const [page, setPage] = useState(1);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const products = useProducts(userId, toProductsQuery({ page, type: null, categoryId: null, availability: null }, search));
  const pagination = products.data?.pagination;

  function type(next: string) {
    setText(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setSearch(parseSearch(next));
      setPage(1);
    }, searchDelay);
  }

  function renderOffer(product: AdminProduct, variantId: string | null, name: string) {
    const component = { ...product, isCombo: product.kind === "COMBO" || product.id === comboId };
    const problem = getComponentProblem(component, variantId);
    const price = component.isCombo ? null : getCurrentPrice(component, variantId, products.dataUpdatedAt);
    const line = value.find((item) => item.productId === product.id && (item.variantId ?? null) === variantId);
    const isBlocked = !!problem && (isPublished || impossible.includes(problem));
    return (
      <div key={variantId} className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <div className="min-w-0 flex-1">
          <p className="wrap-anywhere">{name}</p>
          <p className="text-xs text-muted-foreground">
            {price === null ? (problem !== "NOT_ALLOWED" && t("unknownPrice")) : formatPrice(price)}
          </p>
          {problem && (
            <p className={isBlocked ? "text-xs text-muted-foreground" : "text-xs font-bold text-warning"}>
              {t(`problems.${problem}`)}
            </p>
          )}
        </div>
        {line && <span role="status" className="text-xs font-bold">{t("inCombo", { count: line.quantity || 0 })}</span>}
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label={t("add", { name: variantId ? `${getName(product)} ${name}` : name })}
          disabled={isBlocked || (!line && value.length >= maxComboLines)}
          onClick={() => onAdd({ productId: product.id, variantId, quantity: 1 })}
        >
          <Plus aria-hidden="true" />
        </Button>
      </div>
    );
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        showCloseButton={false}
        // One height, so the window doesn't jump under the finger when the search finds less
        className="flex h-[calc(100dvh-2rem)] flex-col justify-start gap-4 overflow-y-auto p-5 motion-reduce:animate-none sm:h-[min(48rem,calc(100dvh-2rem))] sm:max-w-xl sm:p-6"
      >
        <DialogHeader className="gap-1 pe-10">
          <DialogTitle className="text-xl leading-8">{t("pickTitle")}</DialogTitle>
          <DialogDescription>{t("pickText")}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-search`}>{t("search")}</Label>
          <Input
            id={`${id}-search`}
            value={text}
            maxLength={maxSearchLength}
            onChange={(event) => type(event.target.value)}
            autoComplete="off"
            enterKeyHint="search"
          />
        </div>
        {products.isPending && <Skeleton className="h-60 rounded-lg" />}
        {products.isError && (
          <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-destructive">
            {t("listError")}
            <Button type="button" variant="outline" loading={products.isFetching} onClick={() => products.refetch()}>
              {t("retry")}
            </Button>
          </div>
        )}
        {products.data?.data.length === 0 && <p role="status">{t("noMatches")}</p>}
        <ul className="flex flex-col gap-2">
          {products.data?.data.map((product) => (
            <li key={product.id} className="flex flex-col gap-2 rounded-lg border p-3 text-sm">
              {product.variants.length > 0 ? (
                <>
                  <p className="font-bold wrap-anywhere">{getName(product)}</p>
                  {product.variants.map((choice) => renderOffer(product, choice.id, getName(choice)))}
                </>
              ) : (
                renderOffer(product, null, getName(product))
              )}
            </li>
          ))}
        </ul>
        {pagination && <DataTablePagination pagination={pagination} onPageChange={setPage} />}
        <Button type="button" className="self-start" onClick={onClose}>
          {t("done")}
        </Button>
        <DialogClose render={<Button variant="ghost" size="icon" className="absolute end-4 top-4" />}>
          <X aria-hidden="true" />
          <span className="sr-only">{t("close")}</span>
        </DialogClose>
      </DialogContent>
    </Dialog>
  );
}
