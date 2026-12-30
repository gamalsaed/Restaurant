import { TriangleAlert } from "lucide-react";
import { Alert, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import type { ConfirmDialogProps } from "../_types/products.types";

// Asks before something typed or saved goes away
export function ConfirmDialog({ title, text, confirm, cancel, onConfirm, trigger, isOpen, onClose }: ConfirmDialogProps) {
  return (
    <AlertDialog open={isOpen} onOpenChange={(open) => !open && onClose?.()}>
      {trigger && <AlertDialogTrigger render={trigger} />}
      <AlertDialogContent className="max-w-[calc(100%-2rem)]! gap-5 p-6 sm:max-w-lg!">
        <AlertDialogTitle className="text-xl leading-8 wrap-anywhere md:text-[1.375rem]">{title}</AlertDialogTitle>
        <Alert variant="warning" role="note">
          <TriangleAlert aria-hidden="true" />
          <AlertTitle className="wrap-anywhere">{text}</AlertTitle>
        </Alert>
        <div className="flex flex-wrap gap-3">
          <AlertDialogCancel>{cancel}</AlertDialogCancel>
          <AlertDialogCancel
            render={<Button variant="outline" className="border-destructive text-destructive" />}
            onClick={onConfirm}
          >
            {confirm}
          </AlertDialogCancel>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
