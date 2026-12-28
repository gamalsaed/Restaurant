"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useContext, useLayoutEffect, useState } from "react";
import { useRouter } from "@/i18n/navigation";
import { CartContext } from "@/shared/providers/cart-provider";
import { CartSheet } from "@/app/[locale]/(customer)/cart/_components/cart-sheet";
import { findEditedItem } from "@/app/[locale]/(customer)/cart/_utils/cart.utils";
import { ProductChoices } from "@/app/[locale]/(customer)/products/_components/product-choices";
import type { ProductCustomizerProps } from "@/app/[locale]/(customer)/products/_types/product.types";

export function ProductCustomizer(props: ProductCustomizerProps) {
  return (
    // The product shows right away, then the link is checked for an item to edit
    <Suspense fallback={<ProductWithCart {...props} />}>
      <EditableProduct {...props} />
    </Suspense>
  );
}

function EditableProduct(props: ProductCustomizerProps) {
  const edit = useSearchParams().get("edit");
  const { items } = useContext(CartContext);
  const editedItem = findEditedItem(items, props.product.slug, edit);

  // The key makes the form start again with the choices of that item
  return (
    <ProductWithCart key={editedItem?.id} {...props} editedItem={editedItem} />
  );
}

function ProductWithCart({
  product,
  products,
  category,
  editedItem,
}: ProductCustomizerProps) {
  const [isCartOpen, setIsCartOpen] = useState(false);
  const router = useRouter();

  // Next.js keeps this page when the customer leaves, so close the cart for next time
  useLayoutEffect(() => {
    return () => setIsCartOpen(false);
  }, []);

  return (
    <>
      <ProductChoices
        product={product}
        category={category}
        editedItem={editedItem}
        onSaved={() => {
          if (editedItem) router.push("/cart");
          else setIsCartOpen(true);
        }}
      />
      <CartSheet
        products={products}
        open={isCartOpen}
        onOpenChange={setIsCartOpen}
      />
    </>
  );
}
