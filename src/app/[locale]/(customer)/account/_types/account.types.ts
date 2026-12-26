import type { ReactNode } from "react";
import type { User } from "@/generated/prisma/client";

export type AccountShellProps = {
  title: string;
  children: ReactNode;
};

export type ProfileFormProps = {
  user: Pick<User, "name" | "email" | "phoneNumber">;
};
