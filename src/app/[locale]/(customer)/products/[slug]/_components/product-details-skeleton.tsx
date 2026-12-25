import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

// Same sizes as ProductDetails, so nothing jumps when the product arrives
export function ProductDetailsSkeleton() {
    return (
        <div
            aria-hidden="true"
            className="mt-2 grid items-start gap-3 md:mt-4 md:grid-cols-[3fr_4fr] md:gap-5 md:rtl:grid-cols-[4fr_3fr]"
        >
            <Skeleton className="h-44 rounded-xl md:h-80 md:rtl:order-last xl:h-110" />
            <Card className="gap-0 p-4 md:p-6">
                <Skeleton className="h-4.25 w-20" />
                <Skeleton className="mt-1.5 h-10.25 w-1/2 md:h-14.5" />
                <Skeleton className="mt-1.5 h-5.5 w-3/4" />
            </Card>
        </div>
    );
}
