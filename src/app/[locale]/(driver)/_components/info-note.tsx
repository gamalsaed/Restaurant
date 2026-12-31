import { Info } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import type { InfoNoteProps } from "../_types/driver.types";

export function InfoNote({ title, children }: InfoNoteProps) {
  return (
    <Alert variant="info" role="note">
      <Info aria-hidden="true" />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>{children}</AlertDescription>
    </Alert>
  );
}
