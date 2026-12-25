import { Navbar } from "@/shared/components/navbar";
import { Footer } from "./_components/footer";

export default function CustomerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    // flex-1 pushes the footer to the bottom on short pages
    <div className="flex min-h-dvh flex-col">
      <Navbar />
      <main className="flex-1">{children}</main>
      <Footer />
    </div>
  );
}
