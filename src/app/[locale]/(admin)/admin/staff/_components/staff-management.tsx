"use client";

import { useCallback, useMemo, useState } from "react";
import { createColumnHelper } from "@tanstack/react-table";
import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { StaffMember } from "@/shared/_types/admin-staff.types";
import type { DataTableFeatures } from "@/shared/_types/data-table.types";
import { DataTable } from "@/shared/components/data-table/data-table";
import { useStaff } from "../_hooks/use-staff";
import { StaffDialog } from "./staff-dialog";
import { StaffStatusButton } from "./staff-status-button";

const column = createColumnHelper<DataTableFeatures, StaffMember>();

export function StaffManagement({ userId }: { userId: string }) {
  const t = useTranslations("Admin.Staff");
  const staff = useStaff(userId);
  const [isOpen, setIsOpen] = useState(false);
  // A copy from the moment it was opened, so a refresh of the list can't hide someone else's change.
  // Without one the dialog adds a new account
  const [opened, setOpened] = useState<StaffMember>();
  // A new key gives a form with its own values
  const [formKey, setFormKey] = useState(0);

  const open = useCallback((member?: StaffMember) => {
    setOpened(member);
    setFormKey((key) => key + 1);
    setIsOpen(true);
  }, []);

  const columns = useMemo(
    () =>
      column.columns([
        column.accessor("name", {
          header: t("name"),
          meta: { className: "min-w-40 py-2 whitespace-normal wrap-anywhere" },
          cell: ({ row: { original: member } }) => (
            <>
              <span className="font-bold">
                <bdi>{member.name}</bdi>
              </span>{" "}
              {member.id === userId && <Badge variant="neutral">{t("you")}</Badge>}
              <span className="block text-xs text-muted-foreground">
                <bdi>{member.email}</bdi>
              </span>
            </>
          ),
        }),
        column.accessor("phoneNumber", {
          header: t("phoneNumber"),
          cell: ({ getValue }) => <bdi>{getValue() ?? "—"}</bdi>,
        }),
        column.accessor("role", {
          header: t("role"),
          cell: ({ getValue }) => t(`roles.${getValue()}`),
        }),
        column.accessor("isActive", {
          header: t("status"),
          cell: ({ getValue }) => (
            <Badge variant={getValue() ? "success" : "error"}>
              {t(getValue() ? "active" : "suspended")}
            </Badge>
          ),
        }),
        column.display({
          id: "actions",
          header: t("actions"),
          cell: ({ row: { original: member } }) => (
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                variant="outline"
                className="min-w-0 px-3 text-xs lg:h-9"
                aria-haspopup="dialog"
                aria-label={t("editMember", { name: member.name })}
                onClick={() => open(member)}
              >
                {t("edit")}
              </Button>
              {/* The server refuses it too, or the restaurant could be left without an owner */}
              {member.id !== userId && <StaffStatusButton userId={userId} member={member} />}
            </div>
          ),
        }),
      ]),
    [t, userId, open],
  );

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl leading-9 font-bold">{t("title")}</h1>
          <p className="text-[0.8125rem] leading-5 text-muted-foreground">{t("subtitle")}</p>
        </div>
        <Button aria-haspopup="dialog" onClick={() => open()}>
          <Plus aria-hidden="true" />
          {t("add")}
        </Button>
      </div>
      <div className="mt-5">
        <DataTable
          label={t("title")}
          data={staff.data?.data}
          columns={columns}
          getRowId={(member) => member.id}
          // Not isLoading, that one is false while the computer is offline
          isLoading={staff.isPending}
          isFetching={staff.isFetching}
          skeletonRows={4}
          isError={staff.isError}
          errorMessage={t("loadError")}
          onRetry={staff.refetch}
          emptyMessage={t("empty")}
        />
      </div>
      <StaffDialog
        userId={userId}
        opened={opened}
        formKey={formKey}
        open={isOpen}
        onOpenChange={setIsOpen}
      />
    </>
  );
}
