import { Volume2, VolumeX } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { useSoundMuted } from "../_hooks/use-notification-sound";
import type { NotificationsProps } from "../_types/notification.types";

export function NotificationSoundToggle({ userId }: NotificationsProps) {
  const t = useTranslations("Notifications");
  const { isMuted, toggleMuted } = useSoundMuted(userId);
  const Icon = isMuted ? VolumeX : Volume2;
  const label = t(isMuted ? "unmute" : "mute");

  return (
    // The negative space keeps the header as tall as its title
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={label}
      title={label}
      onClick={toggleMuted}
      className="-my-2 -me-2"
    >
      <Icon aria-hidden="true" className="size-4.5" />
    </Button>
  );
}
