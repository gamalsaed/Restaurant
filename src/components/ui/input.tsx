import * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"
import { cn } from "cn"

type InputProps = React.ComponentProps<"input"> & {
  isError?: boolean
}

function Input({ className, type, isError, ...props }: InputProps) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      aria-invalid={isError || undefined}
      className={cn(
        "h-12 w-full min-w-0 rounded-lg border border-input bg-card px-3.5 py-1 text-base transition-colors outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground dark:bg-input/30",
        // the inset ring makes the border look 2px without moving the text
        "focus-visible:border-ring focus-visible:inset-ring-1 focus-visible:inset-ring-ring",
        "disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-disabled dark:disabled:bg-input/80",
        "aria-invalid:border-destructive aria-invalid:inset-ring-1 aria-invalid:inset-ring-destructive",
        className
      )}
      {...props}
    />
  )
}

export { Input }
