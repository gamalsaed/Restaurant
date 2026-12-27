import type { HomeSectionProps } from "../_types/home.types";

export function HomeSection({ title, children }: HomeSectionProps) {
    return (
        <section>
            <h2 className="mb-3 text-[22px] leading-8 font-bold md:mb-4 md:text-[27px] md:leading-9.75">
                {title}
            </h2>
            {children}
        </section>
    );
}
