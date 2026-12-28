import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import type { AdminUserInfoProps } from "../_types/admin-header.types";

export function AdminUserInfo({ name }: AdminUserInfoProps) {
  // Array.from keeps letters like emoji in one piece
  const [initial = ""] = Array.from(name.trim());

  return (
    <div className="flex min-w-0 items-center gap-2">
      <span className="max-w-40 truncate text-xs font-bold max-md:sr-only">{name}</span>
      <Avatar aria-hidden="true" className="size-7 rounded-md">
        <AvatarFallback className="rounded-md text-sm">{initial.toUpperCase()}</AvatarFallback>
      </Avatar>
    </div>
  );
}
