import type { NotificationAudience, NotificationSound } from "../_types/notification.types";
import type { NotificationType } from "@/generated/prisma/client";

// Made by the browser, so there are no audio files to load. Volume goes from 0 to 1, times are in seconds
export const notificationSounds = {
  standard: {
    volume: 0.25,
    wave: "sine",
    notes: [
      { frequency: 659, start: 0, duration: 0.25 },
      { frequency: 880, start: 0.12, duration: 0.4 },
    ],
  },
  // Longer and rising, so the restaurant can tell it apart without looking
  newOrder: {
    volume: 0.4,
    wave: "triangle",
    notes: [
      { frequency: 523, start: 0, duration: 0.2 },
      { frequency: 659, start: 0.14, duration: 0.2 },
      { frequency: 784, start: 0.28, duration: 0.3 },
      { frequency: 1047, start: 0.5, duration: 0.5 },
    ],
  },
} satisfies Record<string, NotificationSound>;

export type NotificationSoundName = keyof typeof notificationSounds;

// Types that don't use the standard sound
export const specialSounds: Record<
  NotificationAudience,
  Partial<Record<NotificationType, NotificationSoundName>>
> = {
  customer: {},
  admin: { NEW_ORDER: "newOrder" },
  driver: { DRIVER_ASSIGNED: "newOrder" },
};
