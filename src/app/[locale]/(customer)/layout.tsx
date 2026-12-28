import { DiscountProvider } from "./_components/discount-provider";
import { Toaster } from "@/components/ui/sonner";
import { Navbar } from "./_components/navbar";
import { Footer } from "./_components/footer";
import { getProducts, getServerTime } from "./products/_services/product.service";
import { getDiscountChanges } from "./products/_utils/product.utils";

export default async function CustomerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const changes = getDiscountChanges(await getProducts());

  return (
    // flex-1 pushes the footer to the bottom on short pages
    <div className="flex min-h-dvh flex-col">
      <Navbar />
      {/* flex-col lets a page fill the height with flex-1, like the account pages */}
      <main className="flex flex-1 flex-col *:w-full">
        <DiscountProvider serverTime={await getServerTime()} changes={changes}>
          {children}
        </DiscountProvider>
      </main>
      <Footer />
      <Toaster position="top-center" />
    </div>
  );
}
