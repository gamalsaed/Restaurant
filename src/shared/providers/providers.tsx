import { NextIntlClientProvider } from "next-intl";
import { QueryProvider } from "./query-provider";

// Server component on purpose: NextIntlClientProvider picks up locale and messages from the server
export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <NextIntlClientProvider>
      <QueryProvider>{children}</QueryProvider>
    </NextIntlClientProvider>
  );
}
