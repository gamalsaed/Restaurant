import { ArrowLeft } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import type { HeroProps } from "@/shared/_types/home-content.types";
import { HomeImage } from "./home-image";

export function Hero({ eyebrow, title, description, buttonText, image, fallback, href }: HeroProps) {
  const [firstLine, ...otherLines] = title.split("\n");

  return (
    <section className="grid items-center gap-5 px-4 py-5 md:grid-cols-[5fr_6fr] md:gap-8 md:px-7 md:py-9 xl:px-14">
      <div className="relative aspect-16/10 -rotate-1 overflow-hidden rounded-3xl border-6 border-card bg-card shadow-floating md:order-last">
        <HomeImage image={image} fallback={fallback} preload sizes="(min-width: 768px) 52vw, 100vw" />
      </div>

      <div className="flex min-w-0 flex-col items-start gap-3 md:gap-4">
        <p className="text-[13px] leading-5 font-bold text-muted-foreground">{eyebrow}</p>
        {/* pre-line keeps the line breaks written in the title */}
        <h1 className="max-w-full text-[44px] leading-[1.3] font-black wrap-anywhere whitespace-pre-line md:text-[49px] xl:text-[72px]">
          {firstLine}
          {otherLines.length > 0 && <span className="text-primary">{`\n${otherLines.join("\n")}`}</span>}
        </h1>
        <span aria-hidden="true" className="h-1.5 w-32 -rotate-1 rounded-full bg-sun" />
        <p className="text-base leading-6.5 font-semibold md:text-lg md:leading-7.5">{description}</p>
        <Link
          href={href}
          className={buttonVariants({ size: "lg", className: "w-full text-base font-extrabold sm:w-auto md:px-8" })}
        >
          {buttonText}
          <ArrowLeft aria-hidden="true" className="size-5 ltr:rotate-180" />
        </Link>
      </div>
    </section>
  );
}
