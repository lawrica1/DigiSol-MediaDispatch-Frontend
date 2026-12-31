/** Short confirmations shown over the page ("Saved."). Errors stay in the page, next to what they are about. */
export type ToastTone = 'ok' | 'info';
export interface Toast {
  id: number;
  text: string;
  tone: ToastTone;
}

const MAX = 3;
const NONE: readonly Toast[] = [];
let toasts: readonly Toast[] = NONE;
let nextId = 1;
const listeners = new Set<() => void>();
const publish = (next: readonly Toast[]) => {
  toasts = next;
  for (const l of listeners) l();
};

/** Shows a message; the same message again replaces the first, and only the latest three stay. */
export function toast(text: string, tone: ToastTone = 'ok') {
  publish([...toasts.filter((x) => x.text !== text), { id: nextId++, text, tone }].slice(-MAX));
}
export function dismissToast(id: number) {
  publish(toasts.filter((x) => x.id !== id));
}
/** How long a message stays: at least 5 seconds, longer for longer texts. */
export const toastDuration = (text: string) => Math.min(12_000, Math.max(5_000, 2_000 + text.length * 70));

export const toastStore = {
  subscribe(l: () => void) {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  },
  get: () => toasts,
  getServer: () => NONE,
};
