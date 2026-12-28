"use client";

import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { Suspense, useContext, useLayoutEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { CartContext } from "@/shared/providers/cart-provider";
import { CartSheet } from "@/app/[locale]/(customer)/cart/_components/cart-sheet";
import { findEditedItem } from "@/app/[locale]/(customer)/cart/_utils/cart.utils";
import type { ProductOverlayProps, ShownProduct } from "../_types/product.types";
import { closeProduct } from "../_utils/product.utils";
import { ProductChoices } from "./product-choices";

// One window for all screens: from the bottom on phones, in the middle on bigger ones
export function ProductOverlay(props: ProductOverlayProps) {
  return (
    <Suspense fallback={null}>
      <OverlayFromLink {...props} />
    </Suspense>
  );
}

function OverlayFromLink({ products, categories }: ProductOverlayProps) {
  const t = useTranslations("ProductPage");
  const { items } = useContext(CartContext);
  const params = useSearchParams();
  const slug = params.get("product");
  const edit = params.get("edit");

  const product = products.find((product) => product.slug === slug);
  const editedItem = product && findEditedItem(items, product.slug, edit);
  // An old edit link opens nothing, instead of adding the product again by mistake
  const isInLink = product !== undefined && (edit === null || editedItem !== undefined);

  const [isClosing, setIsClosing] = useState(false);
  const [cart, setCart] = useState<"closed" | "next" | "open">("closed");
  const [shown, setShown] = useState<ShownProduct | null>(null);

  // The link changes a moment after closing, so don't wait for it
  if (isClosing && !isInLink) setIsClosing(false);
  const isOpen = isInLink && !isClosing;

  // Kept after closing, so the window isn't empty while it fades out
  if (isOpen && (shown?.product !== product || shown.editedItem !== editedItem)) {
    setShown({ product, editedItem });
  }

  // Next.js keeps this page when the customer leaves, so close the cart for next time
  useLayoutEffect(() => {
    return () => setCart("closed");
  }, []);

  function close() {
    // A second quick press would go back one more page
    if (isClosing) return;
    setIsClosing(true);
    closeProduct();
  }

  return (
    <>
      <Dialog
        open={isOpen}
        onOpenChange={(open) => {
          if (!open) close();
        }}
        // The cart waits for the product to go, so there is never one window over another
        onOpenChangeComplete={(open) => {
          if (!open) setCart((cart) => (cart === "next" ? "open" : cart));
        }}
      >
        <DialogContent
          showCloseButton={false}
          className="start-0 top-auto bottom-0 flex max-h-[90dvh] max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-t-2xl rounded-b-none p-0 motion-reduce:animate-none sm:max-w-none md:start-1/2 md:top-1/2 md:bottom-auto md:max-h-[calc(100dvh-2rem)] md:max-w-[min(62.375rem,calc(100%-2rem))] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-xl rtl:translate-x-0 md:rtl:translate-x-1/2"
        >
          <DialogHeader className="shrink-0 flex-row items-center justify-between p-3 pb-2 md:p-4 md:pb-2">
            <DialogTitle className="text-xl leading-7.5">{t("customizeTitle")}</DialogTitle>
            <DialogClose render={<Button variant="outline" className="min-w-0" />}>
              {t("close")}
              <X aria-hidden="true" />
            </DialogClose>
          </DialogHeader>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:px-4 md:pb-4">
            {shown && (
              <ProductChoices
                key={`${shown.product.slug} ${shown.editedItem?.id}`}
                product={shown.product}
                category={categories.find(({ slug }) => slug === shown.product.category.slug)}
                editedItem={shown.editedItem}
                isOverlay
                onSaved={() => {
                  if (!shown.editedItem) setCart("next");
                  close();
                }}
              />
            )}
          </div>
        </DialogContent>
      </Dialog>

      <CartSheet
        products={products}
        open={cart === "open"}
        onOpenChange={(open) => setCart(open ? "open" : "closed")}
        staysOnPage
      />
    </>
  );
}
