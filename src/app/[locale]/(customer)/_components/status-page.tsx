import { TriangleAlert } from "lucide-react";
import {
    Empty,
    EmptyContent,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from "@/components/ui/empty";
import type { StatusPageProps } from "../_types/status-page.types";

export function StatusPage({ title, description, children }: StatusPageProps) {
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
                <EmptyContent>{children}</EmptyContent>
            </Empty>
        </div>
    );
}
