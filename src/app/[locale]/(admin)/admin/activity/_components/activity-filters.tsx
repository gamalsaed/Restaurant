import { useId, useRef } from "react";
import { ListFilter } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { activityActions, activityEntities } from "@/shared/_schemas/admin-activity.schema";
import type { ActivityFilters as Filters } from "@/shared/_types/admin-activity.types";
import { getActivitySources } from "@/shared/_utils/admin-activity.utils";
import { getToday } from "../../orders/_utils/orders-filters.utils";
import { useStaff } from "../../staff/_hooks/use-staff";
import { ActivityDateFilter } from "./activity-date-filter";
import { ActivitySelect } from "./activity-select";

type ActivityFiltersProps = {
  userId: string;
  timeZone: string;
  filters: Filters;
  hasFilters: boolean;
  // null removes that filter
  onChange: (changes: { [Name in keyof Filters]: Filters[Name] | null }) => void;
  onClear: () => void;
};

export function ActivityFilters({ userId, timeZone, filters, hasFilters, onChange, onClear }: ActivityFiltersProps) {
  const t = useTranslations("Admin.Activity");
  const labelId = useId();
  const sectionRef = useRef<HTMLElement>(null);
  const staff = useStaff(userId);
  const { staffId, from, to, action, entity } = filters;
  const today = getToday(timeZone);

  const people = (staff.data?.data ?? []).map(({ id, name }) => ({ value: id, label: name }));
  // A shared link can name someone who isn't loaded yet or isn't staff anymore. The filter still works
  if (staffId && !people.some(({ value }) => value === staffId)) {
    people.push({ value: staffId, label: t(staff.isPending ? "loadingStaff" : "unknownStaff") });
  }

  return (
    <section
      ref={sectionRef}
      tabIndex={-1}
      aria-labelledby={labelId}
      className="grid gap-3 rounded-xl border bg-card p-4 outline-none sm:grid-cols-2 xl:grid-cols-5"
    >
      <h2 id={labelId} className="sr-only">
        {t("filters")}
      </h2>
      <div className="flex min-w-0 flex-col gap-1">
        <ActivitySelect
          label={t("staff")}
          allLabel={t("allStaff")}
          value={staffId}
          options={people}
          onChange={(value) => onChange({ staffId: value })}
        />
        {staff.isError && (
          <p role="alert" className="text-xs text-destructive">
            {t("staffError")}{" "}
            <Button variant="link" size="xs" className="px-1 underline" onClick={() => staff.refetch()}>
              {t("retry")}
            </Button>
          </p>
        )}
      </div>
      <ActivitySelect
        label={t("entity")}
        allLabel={t("allEntities")}
        value={entity}
        options={activityEntities.map((value) => ({ value, label: t(`entities.${value}`) }))}
        onChange={(value) =>
          onChange({
            entity: value,
            // An action that never happens to it would leave an empty list
            ...(action && value && getActivitySources({ action, entity: value }).length === 0 && { action: null }),
          })
        }
      />
      <ActivitySelect
        label={t("action")}
        allLabel={t("allActions")}
        value={action}
        options={activityActions
          .filter((value) => getActivitySources({ action: value, entity }).length > 0)
          .map((value) => ({ value, label: t(`actions.${value}`) }))}
        onChange={(value) => onChange({ action: value })}
      />
      <ActivityDateFilter
        label={t("from")}
        value={from}
        today={today}
        max={to ?? today}
        onChange={(value) => onChange({ from: value })}
      />
      <ActivityDateFilter
        label={t("to")}
        value={to}
        today={today}
        min={from}
        max={today}
        onChange={(value) => onChange({ to: value })}
      />
      {hasFilters && (
        <Button
          variant="outline"
          className="sm:col-span-full sm:justify-self-start"
          onClick={() => {
            // This button goes away with the filters
            sectionRef.current?.focus();
            onClear();
          }}
        >
          <ListFilter aria-hidden="true" />
          {t("clear")}
        </Button>
      )}
    </section>
  );
}
