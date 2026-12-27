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
      {/* flex-col lets a page fill the height with flex-1, like the account pages */}
      <main className="flex flex-1 flex-col *:w-full">{children}</main>
      <Footer />
    </div>
  );
}
