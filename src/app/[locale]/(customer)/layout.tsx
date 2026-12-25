import { Navbar } from "@/shared/components/navbar";

export default function CustomerLayout({ children }: { children: React.ReactNode }) {
    return (
        <>
            <Navbar />
            <main>{children}</main>
        </>
    );
}
