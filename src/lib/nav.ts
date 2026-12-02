import { router } from 'expo-router';
import { useStore } from '../store';

export const homeFor = () => (useStore.getState().role === 'revivor' ? ('/revivor' as const) : ('/driver' as const));

/** Back, or home when there is nothing to go back to (e.g. after Stripe reloads the page). */
export function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace(homeFor());
}
