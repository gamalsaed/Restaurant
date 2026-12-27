import { TriangleAlert } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import {
    Empty,
    EmptyContent,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from "@/components/ui/empty";
import { Link } from "@/i18n/navigation";
import { cn } from "cn";
import type { StatusPageProps } from "../_types/status-page.types";

export function StatusPage({ title, description, href, linkText }: StatusPageProps) {
    return (
        <div className="mx-auto w-full max-w-3xl px-4 py-6 md:px-6 md:py-10">
            <Empty>
                <EmptyHeader className="max-w-lg">
                    <EmptyMedia variant="icon">
                        <TriangleAlert aria-hidden="true" />
                    </EmptyMedia>
                    <EmptyTitle>
                        <h1>{title}</h1>
                    </EmptyTitle>
                    <EmptyDescription>{description}</EmptyDescription>
                </EmptyHeader>
                <EmptyContent>
                    <Link href={href} className={cn(buttonVariants())}>
                        {linkText}
                    </Link>
                </EmptyContent>
            </Empty>
        </div>
    );
}
