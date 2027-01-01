import { useCallback, useLayoutEffect, useRef, useState } from "react";
import type { TripAction } from "../_types/trip-actions.types";

// Which confirmation is open, for the pages that send a trip or take an order out of it.
// The refs stay in here: what comes out is either safe to read while drawing, or a function
export function useTripDialog() {
  // It stays while the dialog closes, so its text doesn't vanish during the animation
  const [action, setAction] = useState<TripAction>();
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLElement>(null);
  const fallbackRef = useRef<HTMLDivElement>(null);

  // Next.js keeps a page in memory after leaving it. Coming back shouldn't show an old dialog
  useLayoutEffect(() => () => setIsOpen(false), []);

  // Where the keyboard goes when the button that opened the dialog is gone
  const setFallback = useCallback((element: HTMLDivElement | null) => {
    fallbackRef.current = element;
  }, []);

  function open(nextAction: TripAction, trigger: HTMLElement) {
    triggerRef.current = trigger;
    setAction(nextAction);
    setIsOpen(true);
  }

  const close = () => setIsOpen(false);

  // It worked, so the button that opened it is about to go
  function finish() {
    triggerRef.current = null;
    close();
  }

  // Asked when the dialog closes, so it sees what is on the page by then
  function getFinalFocus() {
    const trigger = triggerRef.current;
    return trigger?.isConnected && !trigger.matches(":disabled") ? trigger : fallbackRef.current;
  }

  return { dialog: { action, isOpen, close, finish, getFinalFocus }, open, setFallback };
}
