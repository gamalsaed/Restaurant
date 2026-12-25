import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

// Same sizes as ProductDetails, so nothing jumps when the product arrives
export function ProductDetailsSkeleton() {
    return (
        <div
            aria-hidden="true"
            className="mt-2 grid items-start gap-3 md:mt-4 md:grid-cols-[3fr_4fr] md:gap-5 md:rtl:grid-cols-[4fr_3fr]"
        >
            <Card className="gap-0 overflow-hidden p-0 md:rtl:order-last">
                <Skeleton className="h-44 rounded-none md:h-80 xl:h-110" />
                <div className="px-4 py-2.5 md:p-5">
                    <Skeleton className="h-5 w-1/3 md:h-20 md:w-1/2" />
                </div>
            </Card>
            <Card className="gap-0 p-4 md:p-6">
                <Skeleton className="h-4.25 w-20" />
                <Skeleton className="mt-1.5 h-10.25 w-1/2 md:h-14.5" />
                <Skeleton className="mt-1.5 h-5.5 w-3/4" />
            </Card>
        </div>
    );
}
