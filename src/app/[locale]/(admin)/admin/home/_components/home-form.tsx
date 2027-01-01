import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { type FormEvent, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { newHomeContentSchema } from "@/shared/_schemas/home-content.schema";
import type { AdminHome, HomeContent } from "@/shared/_types/home-content.types";
import { ErrorBox } from "@/shared/components/error-box";
import { ConfirmDialog } from "../../menu/_components/confirm-dialog";
import { useSaveHome } from "../_hooks/use-home";
import { HomeRequestError, withPhotos } from "../_services/home-client.service";
import type { HomeFormProps, HomePhotos } from "../_types/home-form.types";
import { getErrors, isSame } from "../_utils/home-form.utils";
import { BannersCard } from "./banners-card";
import { HeroCard } from "./hero-card";
import { HomePreview } from "./home-preview";
import { SectionsCard } from "./sections-card";

// 401 and 403 aren't here, the page itself changes for those
function getProblem(error: Error) {
  if (error.cause === 401 || error.cause === 403) return undefined;
  // Without an answer it may have been saved
  if (!(error instanceof HomeRequestError)) return "unknown";
  if (error.code === "IMAGE_UPLOADS_OFF") return "uploadsOff";
  if (error.code === "IMAGE_FAILED") return "imageFailed";
  if (error.cause === 404) return "missingTarget";
  return error.cause === 400 ? "invalid" : "failed";
}

export function HomeForm({ userId, defaults, latest, hasRefreshError, onReload }: HomeFormProps) {
  const t = useTranslations("Admin.Home");
  const form = useRef<HTMLFormElement>(null);
  // The copy the form was filled from. A save sends its version
  const [opened, setOpened] = useState(latest);
  const [content, setContent] = useState(latest.content);
  const [photos, setPhotos] = useState<HomePhotos>({});
  // Nothing is marked as wrong before the first try to save
  const [isChecked, setChecked] = useState(false);
  const [isReloading, setReloading] = useState(false);
  const isSaving = useRef(false);
  const { mutate, isPending, error, variables, reset: resetSave } = useSaveHome(userId);

  // Next.js keeps this page when the admin leaves, so make saving ready for next time
  useLayoutEffect(() => {
    return () => {
      isSaving.current = false;
      resetSave();
    };
  }, [resetSave]);

  // What a save would send now
  const typed = withPhotos(content, photos);
  const checked = newHomeContentSchema.safeParse(typed);
  const draft = checked.data ?? typed;
  const errors = isChecked ? getErrors(checked.error) : {};
  const hasChanges = !isSame(draft, opened.content);
  // The versions are dates written the same way, so they compare as text
  const isNewer = (latest.version ?? "") > (opened.version ?? "");

  function open(next: AdminHome) {
    setOpened(next);
    setContent(next.content);
    setPhotos({});
    setChecked(false);
  }

  // Move to a newer copy only when nothing typed would be lost. After a save it's our own
  if (!isPending && isNewer && (!hasChanges || isSame(draft, latest.content))) open(latest);

  // What went wrong belongs to the copy it was sent from
  const failure = error && variables?.version === opened.version ? error : null;
  const isConflict = failure instanceof HomeRequestError && failure.code === "HOME_CHANGED";
  // Not while saving, our own change would look like someone else's
  const isStale = !isPending && (isConflict || isNewer);
  const problem = failure && !isConflict ? getProblem(failure) : undefined;

  // A picture can be ready only after the save started. Taking it then would look like someone else's change
  function change(part: Partial<HomeContent>) {
    if (!isSaving.current) setContent((now) => ({ ...now, ...part }));
  }

  function changePhoto(key: string, photo?: Blob) {
    if (isSaving.current) return;
    setPhotos((now) => {
      const next = { ...now };
      if (photo) next[key] = photo;
      else delete next[key];
      return next;
    });
  }

  function save(event: FormEvent) {
    event.preventDefault();
    // Two quick submits can both arrive before the button is disabled
    if (isSaving.current || isStale || !hasChanges) return;
    if (!checked.success) {
      // The errors have to be on the page before one can get the focus
      flushSync(() => setChecked(true));
      form.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-image-error]')?.focus();
      return;
    }
    isSaving.current = true;
    mutate(
      { content: checked.data, photos, version: opened.version },
      {
        onSuccess: () => toast.success(t("success")),
        onSettled: () => {
          isSaving.current = false;
        },
      },
    );
  }

  async function reload() {
    setReloading(true);
    const next = await onReload();
    setReloading(false);
    // If it failed, keep what is typed and let the admin try again
    if (!next) return;
    resetSave();
    open(next);
  }

  return (
    <form ref={form} noValidate className="flex flex-col gap-5" onSubmit={save}>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <h1 className="text-2xl leading-9 font-bold">{t("title")}</h1>
          <p className="text-[0.8125rem] leading-5 text-muted-foreground">{t("subtitle")}</p>
        </div>
        <Button
          type="submit"
          className="w-full sm:w-auto"
          loading={isPending}
          disabled={!hasChanges || isStale}
          // Keeps the keyboard focus here while it saves
          focusableWhenDisabled={isPending}
        >
          {!isPending && <Check aria-hidden="true" />}
          {t("save")}
        </Button>
      </div>

      {hasRefreshError && <ErrorBox error={t("refreshFailed")} />}
      {isStale && (
        <div className="flex flex-col items-start gap-2">
          <ErrorBox error={t("conflict.text")} />
          <ConfirmDialog
            title={t("conflict.confirmTitle")}
            text={t("conflict.confirmText")}
            confirm={t("conflict.confirm")}
            cancel={t("conflict.cancel")}
            onConfirm={reload}
            trigger={
              <Button type="button" variant="outline" loading={isReloading}>
                {t("conflict.reload")}
              </Button>
            }
          />
        </div>
      )}
      <ErrorBox error={problem && t(`errors.${problem}`)} />
      {Object.keys(errors).length > 0 && <ErrorBox error={t("errors.fields")} />}

      {/* What is being saved can't change under it */}
      <div inert={isPending} className="flex flex-col gap-4">
        <div className="grid items-start gap-4 xl:grid-cols-2">
          <HeroCard
            hero={content.hero}
            photo={photos.hero}
            defaults={defaults}
            targets={latest.targets}
            errors={errors}
            onChange={(hero, photo) => {
              change({ hero });
              changePhoto("hero", photo);
            }}
          />
          <SectionsCard sections={content.sections} onChange={(sections) => change({ sections })} />
        </div>
        <BannersCard
          banners={content.banners}
          photos={photos}
          targets={latest.targets}
          errors={errors}
          onChange={(banner, photo) => {
            change({ banners: content.banners.map((old) => (old.id === banner.id ? banner : old)) });
            changePhoto(banner.id, photo);
          }}
          onListChange={(banners) => {
            change({ banners });
            // A removed banner must not upload its picture
            for (const { id } of content.banners) {
              if (!banners.some((banner) => banner.id === id)) changePhoto(id);
            }
          }}
        />
        <HomePreview content={content} photos={photos} defaults={defaults} targets={latest.targets} />
      </div>
    </form>
  );
}
