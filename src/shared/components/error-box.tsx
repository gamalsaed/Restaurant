import { CircleAlert } from "lucide-react";

type ErrorBoxProps = {
    error?: string | null;
};

export function ErrorBox({ error }: ErrorBoxProps) {
    if (!error?.trim()) return null;

    return (
        <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-destructive/25 bg-error-surface px-3.5 py-3 text-sm font-medium text-destructive dark:bg-destructive/10"
        >
            <CircleAlert aria-hidden="true" className="size-5 shrink-0" />
            <p dir="auto" className="min-w-0 wrap-anywhere">{error}</p>
        </div>
    );
}
