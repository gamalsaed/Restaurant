import { useEffect, useRef, useSyncExternalStore } from "react";
import type { NewNotification, NotificationAudience } from "../_types/notification.types";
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
  notifications: NewNotification[] | undefined,
) {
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
    if (arrived.length > 0) announceNotifications(userId, audience, arrived);
  }, [notifications, audience, userId]);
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
