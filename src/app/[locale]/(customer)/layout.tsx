import { Navbar } from "./_components/navbar";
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
      {/* A page with a sidebar fills the height, so the sidebar reaches the footer */}
      <main className="flex-1 has-data-[slot=sidebar-wrapper]:flex">{children}</main>
      <Footer />
    </div>
  );
}
