import { cn } from "cn";
import type { HomeSectionProps } from "../_types/home.types";

export function HomeSection({ title, action, isCentered, children }: HomeSectionProps) {
    return (
        <section>
            <div
                className={cn(
                    "mb-3 flex items-center justify-between gap-x-4 md:mb-5",
                    isCentered &&
                        "before:h-0.75 before:flex-1 before:rounded-full before:bg-sun after:h-0.75 after:flex-1 after:rounded-full after:bg-sun",
                )}
            >
                <h2 className="min-w-0 text-2xl leading-9 font-black md:text-[32px] md:leading-11.5">{title}</h2>
                {action}
            </div>
            {children}
        </section>
    );
}
