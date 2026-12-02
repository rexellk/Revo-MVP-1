import { Alert, Platform } from 'react-native';
import { create } from 'zustand';

/** A short message at the bottom of the screen. Shown by <ToastHost /> (components/layout.tsx). */
export const useToast = create<{ text: string | null }>(() => ({ text: null }));

let timer: ReturnType<typeof setTimeout> | undefined;

export function toast(text: string) {
  clearTimeout(timer);
  useToast.setState({ text });
  timer = setTimeout(() => useToast.setState({ text: null }), 4500);
}

/** What went wrong and how to fix it, in one short message. */
export const notify = (title: string, message?: string) => toast(message ? `${title}. ${message}` : title);

/** Turns any error into words a person can act on. */
export function errText(e: unknown, fallback = 'Try again in a moment.') {
  const m = e instanceof Error ? e.message : '';
  if (/failed to fetch|network request failed|load failed|failed to send a request/i.test(m)) return 'No internet connection. Check it and try again.';
  return m || fallback;
}

/** For choices that can't be undone. Resolves true when the user taps the confirm button. */
export function confirmAsk(title: string, message: string, confirmLabel: string, cancelLabel = 'Cancel'): Promise<boolean> {
  // Alert.alert does nothing on web, so use the browser's own dialog there.
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(`${title}\n\n${message}`));
  return new Promise((resolve) =>
    Alert.alert(title, message, [
      { text: cancelLabel, style: 'cancel', onPress: () => resolve(false) },
      { text: confirmLabel, style: 'destructive', onPress: () => resolve(true) },
    ]),
  );
}
