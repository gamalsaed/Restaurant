import * as React from "react"
import { cn } from "cn"

type TextareaProps = React.ComponentProps<"textarea"> & {
  isError?: boolean
}

function Textarea({ className, isError, ...props }: TextareaProps) {
  return (
    <textarea
      data-slot="textarea"
      aria-invalid={isError || undefined}
      className={cn(
        "flex field-sizing-content min-h-18 w-full rounded-lg border border-input bg-card px-3 py-2 text-base transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:inset-ring-1 focus-visible:inset-ring-ring disabled:cursor-not-allowed disabled:bg-disabled aria-invalid:border-destructive aria-invalid:inset-ring-1 aria-invalid:inset-ring-destructive md:text-sm dark:bg-input/30 dark:disabled:bg-input/80",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
