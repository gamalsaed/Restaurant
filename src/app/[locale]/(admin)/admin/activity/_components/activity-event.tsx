import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { isStaffRole } from "@/lib/permissions";
import { activityFields } from "@/shared/_schemas/admin-activity.schema";
import type { ActivityChange, ActivityItem, ActivityValue } from "@/shared/_types/admin-activity.types";
import { useOrderFormat } from "../../orders/[orderId]/_hooks/use-order-format";
import { getEntityHref } from "../_utils/activity.utils";

type ActivityEventProps = { item: ActivityItem; timeZone: string; currency: string };

// Keeps an Arabic name inside an English sentence, or the other way around, in its place
const isolate = (text: string) => `\u2068${text}\u2069`;

function useChangeText(settings: Pick<ActivityEventProps, "timeZone" | "currency">) {
  const t = useTranslations("Admin.Activity");
  const tRoles = useTranslations("Admin.Staff.roles");
  const tOrderStatus = useTranslations("OrderStatus");
  const format = useOrderFormat(settings);

  function getValue(field: ActivityChange["field"], value: Exclude<ActivityValue, null>) {
    const text = String(value);
    switch (activityFields[field]) {
      case "money":
        return format.price(text);
      case "percent":
        return `${text}%`;
      case "yesNo":
        return t(value ? "yes" : "no");
      case "date":
        return format.dateTime(text);
      case "productStatus":
        return t(`productStatuses.${text as "DRAFT"}`);
      case "account":
        return t(`accounts.${text as "ACTIVE"}`);
      case "orderStatus":
        return tOrderStatus(text as "PENDING");
      case "role":
        return isStaffRole(text) ? tRoles(text) : text;
      default:
        return isolate(text);
    }
  }

  return ({ field, item, from, to }: ActivityChange) => {
    const label = t(`fields.${field}`);
    const name = item ? t("fieldOfItem", { field: label, item: isolate(item.nameAr) }) : label;
    if (from === null && to === null) return t("hiddenChange", { field: name });
    if (from === null) return t("newValue", { field: name, to: getValue(field, to!) });
    if (to === null) return t("removedValue", { field: name, from: getValue(field, from) });
    return t("changedValue", { field: name, from: getValue(field, from), to: getValue(field, to) });
  };
}

export function ActivityEvent({ item, timeZone, currency }: ActivityEventProps) {
  const t = useTranslations("Admin.Activity");
  const tRoles = useTranslations("Admin.Staff.roles");
  const format = useOrderFormat({ timeZone, currency });
  const getText = useChangeText({ timeZone, currency });
  const { action, entity, entityName, actor, isAutomatic, changes, createdAt } = item;
  const href = getEntityHref(item);
  const name = entityName ?? t("open");

  function getActor() {
    if (isAutomatic) return t("automatic");
    if (!actor) return t("deletedAccount");
    const by = isolate(actor.name);
    return isStaffRole(actor.role) ? t("byWithRole", { name: by, role: tRoles(actor.role) }) : t("by", { name: by });
  }

  return (
    <li className="flex flex-col gap-1 p-4 text-sm sm:flex-row sm:justify-between sm:gap-4">
      <div className="min-w-0 wrap-anywhere">
        <p className="font-bold">
          {t(`titles.${action}`, { entity: t(`entities.${entity}`) })}
          {(entityName || href) && ": "}
          {href ? (
            <Link href={href} className="text-primary underline-offset-4 hover:underline">
              <bdi>{name}</bdi>
            </Link>
          ) : (
            entityName && <bdi>{entityName}</bdi>
          )}
        </p>
        <p className="text-xs text-muted-foreground">{getActor()}</p>
        {changes.length > 0 && (
          <ul className="mt-1.5 flex flex-col gap-0.5 text-[0.8125rem]">
            {changes.map((change, index) => (
              // The history never changes, so the place is a safe key
              <li key={index}>{getText(change)}</li>
            ))}
          </ul>
        )}
      </div>
      <time dateTime={createdAt} className="shrink-0 text-xs text-muted-foreground">
        {format.dateTime(createdAt)}
      </time>
    </li>
  );
}
