import type { DetailRowProps, SectionProps } from "../_types/order-details.types";

export function OrderSection({ title, children }: SectionProps) {
  return (
    <section className="border-b pb-3 last:border-b-0 last:pb-0">
      <h3 className="mt-7 mb-5 text-xl leading-8 font-bold md:mt-10 md:mb-8 md:text-2xl md:leading-9">
        {title}
      </h3>
      {children}
    </section>
  );
}

// Inside a <dl>
export function DetailRow({ label, children }: DetailRowProps) {
  return (
    <div className="flex justify-between gap-6">
      <dt className="min-w-0 text-muted-foreground wrap-anywhere">{label}</dt>
      <dd className="max-w-[65%] min-w-0 text-end font-bold wrap-anywhere">{children}</dd>
    </div>
  );
}
