import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import {
  getHourlyOrders, getOverviewDrivers, getOverviewOrders,
} from "@/shared/_services/admin-overview-operations.service";
import type { AdminOverview } from "@/shared/_types/admin-report.types";

type Props = { overview: AdminOverview; canOpenOrders: boolean; canManageDrivers: boolean };

export async function OperationsSummary({ overview, canOpenOrders, canManageDrivers }: Props) {
  const { report, incoming } = overview;
  const { from, to } = report.ranges[report.period];
  const url = "/admin/orders?date=" + from + (from === to ? "" : "&endDate=" + to);
  const [t, status, hourly, orders, drivers] = await Promise.all([
    getTranslations("Admin.Tools"),
    getTranslations("OrderStatus"),
    getHourlyOrders(report.date, report.timeZone),
    canOpenOrders ? getOverviewOrders({ from, to }, report.timeZone) : null,
    canManageDrivers ? getOverviewDrivers() : null,
  ]);
  const peak = Math.max(1, ...hourly);
  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {incoming.filter(row => row.status !== "CANCELLED" && row.status !== "REJECTED").map(row => {
          const content = <>{status(row.status)}<strong className="block text-2xl">{row.orders}</strong></>;
          const style = "rounded-xl border bg-card p-4";
          return canOpenOrders
            ? <Link key={row.status} className={style + " hover:border-primary"} href={url + "&status=" + row.status}>{content}</Link>
            : <div key={row.status} className={style}>{content}</div>;
        })}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {orders && (
          <section className="rounded-xl border bg-card p-4">
            <div className="flex flex-wrap justify-between gap-2 font-bold">
              <h2>{t("recent")}</h2>
              <Link className="text-primary underline" href={url}>{t("manage")}</Link>
            </div>
            {!orders.recent.length && <p>{t("empty")}</p>}
            {orders.recent.map(row => (
              <Link key={row.id} href={"/admin/orders/" + row.id}
                className="mt-3 flex flex-wrap justify-between gap-2 border-t pt-3 text-sm hover:text-primary">
                <bdi>#{row.number}</bdi><bdi className="wrap-anywhere">{row.customerName}</bdi>
                <bdi>{row.total} {report.currency}</bdi><span>{status(row.status)}</span>
                <bdi>{row.time}</bdi>
              </Link>
            ))}
          </section>
        )}
        {drivers && (
          <section className="rounded-xl border bg-card p-4">
            <h2 className="font-bold">{t("roster")} <bdi>{drivers.filter(d => d.state === "available").length} / {drivers.length}</bdi></h2>
            <div className="max-h-60 overflow-y-auto">
              {drivers.map(driver => (
                <Link key={driver.id} href={"/admin/delivery/" + driver.id}
                  className="mt-3 flex justify-between gap-2 border-t pt-3 text-sm hover:text-primary">
                  <bdi>{driver.name}</bdi><span>{t(driver.state)}</span>
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>
      <section className="rounded-xl border bg-card p-4">
        <h2 className="font-bold">{t("hourly")} · <bdi>{report.date}</bdi></h2>
        <ol dir="ltr" className="mt-4 grid grid-cols-6 gap-2 sm:grid-cols-12 xl:grid-cols-24">
          {hourly.map((count, hour) => (
            <li key={hour} className="flex flex-col items-center justify-end gap-1 text-xs">
              <strong>{count}</strong>
              <div className="w-full rounded-t bg-primary" style={{ height: 80 * count / peak }} />
              <span>{String(hour).padStart(2, "0")}:00</span>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
