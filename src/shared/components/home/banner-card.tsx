import { Link } from "@/i18n/navigation";
import type { BannerCardProps } from "@/shared/_types/home-content.types";
import { HomeImage } from "./home-image";

export function BannerCard({ title, text, image, href }: BannerCardProps) {
  return (
    <Link
      href={href}
      className="group flex h-full flex-col overflow-hidden rounded-2xl border bg-card outline-none transition-colors hover:border-primary motion-reduce:transition-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <span className="relative block aspect-video w-full">
        <HomeImage image={image} sizes="(min-width: 768px) 50vw, 100vw" />
      </span>
      <span className="flex flex-col gap-1 p-4">
        <span className="text-xl leading-8 font-black wrap-anywhere group-hover:text-primary">{title}</span>
        <span className="text-sm wrap-anywhere text-muted-foreground">{text}</span>
      </span>
    </Link>
  );
}
