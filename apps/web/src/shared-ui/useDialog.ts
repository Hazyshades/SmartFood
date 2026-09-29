import { useCallback, useEffect, useRef, useState } from "react";

/** Matches --sf-dur-slow. Keep in step with styles.css. */
const ENTER_MS = 260;
/** Exit is deliberately faster than enter. */
const EXIT_MS = 180;

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Overlay behaviour shared by every dialog in the app: Escape to dismiss, a
 * Tab loop trapped inside the panel, a background scroll lock, focus moved in
 * on open and restored on close.
 *
 * It also owns `data-state`, which styles.css drives the enter and exit
 * transitions from (`@starting-style` for the enter, `allow-discrete` display
 * for the exit). `requestClose` animates out first and only then calls
 * `onClose`, so the panel is never cut off mid-frame.
 */
export function useDialog<T extends HTMLElement = HTMLDivElement>(onClose: () => void) {
  const panelRef = useRef<T>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const exitTimerRef = useRef<number | null>(null);
  const [state, setState] = useState<"open" | "closed">("open");

  const requestClose = useCallback(() => {
    if (exitTimerRef.current !== null) return;
    setState("closed");
    exitTimerRef.current = window.setTimeout(onClose, EXIT_MS);
  }, [onClose]);

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    restoreFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    panel.querySelector<HTMLElement>(FOCUSABLE)?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        requestClose();
        return;
      }
      if (event.key !== "Tab") return;
      const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (item) => item.offsetParent !== null || item === document.activeElement,
      );
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [requestClose]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useEffect(
    () => () => {
      if (exitTimerRef.current !== null) window.clearTimeout(exitTimerRef.current);
      restoreFocusRef.current?.focus();
    },
    [],
  );

  return { panelRef, state, requestClose } as const;
}

/** Exposed for the overlay tests and for callers that need to mirror the timing. */
export const dialogTimings = { enter: ENTER_MS, exit: EXIT_MS } as const;
