import { cn } from "cn";

// Wraps a Checkbox or RadioGroupItem with its text, so the whole box is clickable
export function OptionLabel({ className, ...props }: React.ComponentProps<"label">) {
    return (
        <label
            className={cn(
                "flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-sm font-bold transition-colors",
                "has-data-checked:border-primary has-data-checked:bg-cream",
                "has-focus-visible:border-ring has-focus-visible:inset-ring-1 has-focus-visible:inset-ring-ring",
                // the box itself shows the focus, so the control inside does not repeat it
                "*:ring-0!",
                "has-data-disabled:cursor-not-allowed has-data-disabled:bg-disabled has-data-disabled:text-muted-foreground",
                className
            )}
            {...props}
        />
    );
}
