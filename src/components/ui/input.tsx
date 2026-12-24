import * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"
import { cn } from "cn"

type InputProps = React.ComponentProps<"input"> & {
  isError?: boolean
  // 44px by default, lg is the 48px field of the customer screens
  inputSize?: "default" | "lg"
}

function Input({
  className,
  type,
  isError,
  inputSize = "default",
  ...props
}: InputProps) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      aria-invalid={isError || undefined}
      className={cn(
        "w-full min-w-0 rounded-lg border border-input bg-card py-1 transition-colors outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground dark:bg-input/30",
        // 16px text on phones stops iOS from zooming in on focus
        inputSize === "lg" ? "h-12 px-3.5 text-base" : "h-11 px-3 text-base md:text-sm",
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
