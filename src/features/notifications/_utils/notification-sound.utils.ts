import {
  notificationSounds,
  specialSounds,
  type NotificationSoundName,
} from "../_constants/notification-sounds";
import type {
  NewNotification,
  NotificationAudience,
  NotificationSound,
} from "../_types/notification.types";

const heardCount = 50;

const mutedKey = (userId: string) => `notification-sound-muted:${userId}`;
const heardKey = (userId: string) => `notification-sound-heard:${userId}`;

// The list comes newest first. An unknown one below all the known ones is old,
// it only moved up because another one was deleted
export function findNewNotifications<T extends NewNotification>(list: T[], knownIds: Set<string>) {
  const lastKnown = list.findLastIndex(({ id }) => knownIds.has(id));
  return list.filter(
    ({ id, isRead }, index) =>
      !isRead && !knownIds.has(id) && (lastKnown === -1 || index < lastKnown),
  );
}

// Many can arrive together but only one sound plays, so a special one wins
export function pickSound(
  audience: NotificationAudience,
  notifications: NewNotification[],
): NotificationSoundName {
  for (const { type } of notifications) {
    const special = specialSounds[audience][type];
    if (special) return special;
  }
  return "standard";
}

export function isSoundMuted(userId: string) {
  return localStorage.getItem(mutedKey(userId)) === "true";
}

export function setSoundMuted(userId: string, isMuted: boolean) {
  const key = mutedKey(userId);
  localStorage.setItem(key, String(isMuted));
  // The browser only tells the other tabs
  window.dispatchEvent(new StorageEvent("storage", { key }));
}

let audio: AudioContext | undefined;

// Browsers block sound until the user clicks or types, so call this when they do
export async function unlockAudio() {
  try {
    audio ??= new AudioContext();
    if (audio.state !== "running") await audio.resume();
  } catch {
    // No sound on this browser, everything else still works
  }
}

async function isAudioReady() {
  // While it's blocked, resume() can wait forever
  await Promise.race([unlockAudio(), wait(0.3)]);
  return audio?.state === "running";
}

const wait = (seconds: number) => new Promise((resolve) => setTimeout(resolve, seconds * 1000));

async function playSound({ volume, wave, notes }: NotificationSound) {
  if (!audio) return;

  for (const { frequency, start, duration } of notes) {
    const from = audio.currentTime + start;
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = wave;
    oscillator.frequency.value = frequency;
    // Fade in and out, a sudden start or stop makes a click
    gain.gain.setValueAtTime(0, from);
    gain.gain.linearRampToValueAtTime(volume, from + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, from + duration);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start(from);
    oscillator.stop(from + duration);
  }

  await wait(Math.max(...notes.map(({ start, duration }) => start + duration)));
}

export async function announceNotifications(
  userId: string,
  audience: NotificationAudience,
  notifications: NewNotification[],
) {
  async function announce() {
    const heard: string[] = JSON.parse(localStorage.getItem(heardKey(userId)) ?? "[]");
    const unheard = notifications.filter(({ id }) => !heard.includes(id));
    if (unheard.length === 0) return;

    const isMuted = isSoundMuted(userId);
    // Don't save them here: another tab may be allowed to play
    if (!isMuted && !(await isAudioReady())) return;

    // Saved when muted too, or a slower tab could play them after unmuting
    const ids = [...unheard.map(({ id }) => id), ...heard].slice(0, heardCount);
    localStorage.setItem(heardKey(userId), JSON.stringify(ids));
    if (!isMuted) await playSound(notificationSounds[pickSound(audience, unheard)]);
  }

  try {
    // One tab at a time until its sound ends, so tabs never repeat or overlap.
    // Locks only exist on https and localhost
    if (navigator.locks) await navigator.locks.request(heardKey(userId), announce);
    else await announce();
  } catch (error) {
    console.warn("Notification sound failed", error);
  }
}
