import { Navbar } from "../(customer)/_components/navbar";
import { SignInHero } from "./_components/sign-in-hero";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
    return (
        <div className="customer-theme min-h-dvh bg-background">
            <Navbar />
            <main>
                <div className="mx-auto grid max-w-360 items-start gap-6 px-4 py-6 md:px-7.5 md:py-10 lg:grid-cols-[1.45fr_1fr] xl:px-18">
                    {children}
                    <SignInHero />
                </div>
            </main>
        </div>
    );
}
