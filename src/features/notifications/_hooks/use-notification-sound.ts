import { createElement, useEffect, useRef, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import type { NotificationsPage } from "@/shared/_types/notification.types";
import type { NotificationAudience } from "../_types/notification.types";
import { getMessageKey } from "../_utils/notification-message.utils";
import { useComboMessage } from "./use-combo-message";
import {
  announceNotifications,
  findNewNotifications,
  isSoundMuted,
  setSoundMuted,
  unlockAudio,
} from "../_utils/notification-sound.utils";

// Call it once per page, from a component that stays when the page changes
export function useNotificationSound(
  audience: NotificationAudience,
  userId: string,
  notifications: NotificationsPage["notifications"] | undefined,
) {
  const t = useTranslations("Notifications");
  const getComboMessage = useComboMessage();
  const knownIds = useRef<Set<string>>(null);

  useEffect(() => {
    document.addEventListener("click", unlockAudio, true);
    document.addEventListener("keydown", unlockAudio, true);
    return () => {
      document.removeEventListener("click", unlockAudio, true);
      document.removeEventListener("keydown", unlockAudio, true);
    };
  }, []);

  useEffect(() => {
    if (!notifications) return;

    const known = knownIds.current;
    knownIds.current = new Set([...(known ?? []), ...notifications.map(({ id }) => id)]);
    // The first list is what was already there, so it stays silent
    if (!known) return;

    const arrived = findNewNotifications(notifications, known);
    if (arrived.length === 0) return;
    void announceNotifications(userId, audience, arrived);
    if (audience !== "customer") {
      for (const item of arrived) {
        if ("comboId" in item) {
          const { title, description } = getComboMessage(item);
          toast.warning(title, { id: item.id, description });
          continue;
        }
        const message = getMessageKey(item);
        const show = item.type === "DELIVERY_FAILED" ? toast.warning : toast.info;
        show(t(`${message}.title`), {
          id: item.id,
          description: t.rich(`${message}.description`, {
            number: String(item.orderNumber),
            bdi: (text) => createElement("bdi", { dir: "ltr" }, text),
          }),
        });
      }
    }
  }, [notifications, audience, userId, t, getComboMessage]);
}

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

export function useSoundMuted(userId: string) {
  const isMuted = useSyncExternalStore(
    subscribe,
    () => isSoundMuted(userId),
    () => false,
  );

  return { isMuted, toggleMuted: () => setSoundMuted(userId, !isMuted) };
}
