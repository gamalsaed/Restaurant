import { NextIntlClientProvider } from "next-intl";
import { DirectionProvider } from "@/components/ui/direction";
import { CartProvider } from "./cart-provider";
import { QueryProvider } from "./query-provider";

type ProvidersProps = {
  children: React.ReactNode;
  dir: "rtl" | "ltr";
};

// Server component on purpose: NextIntlClientProvider picks up locale and messages from the server
export function Providers({ children, dir }: ProvidersProps) {
  return (
    <DirectionProvider direction={dir}>
      <NextIntlClientProvider>
        <QueryProvider>
          <CartProvider>{children}</CartProvider>
        </QueryProvider>
      </NextIntlClientProvider>
    </DirectionProvider>
  );
}
