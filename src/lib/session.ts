import { router } from 'expo-router';
import { useStore } from '../store';
import { signOutBackend } from './auth';
import { confirmAsk } from './notify';
import { fetchMyRevivor } from './verification';

/**
 * Sends a signed-in user to the mechanic side based on Supabase, not app memory:
 * no profile -> sign-up; profile -> Board.
 */
export async function enterRevivorSide(): Promise<void> {
  const mine = await fetchMyRevivor();
  useStore.getState().setRole('revivor');
  if (mine) {
    useStore.getState().hydrateMe(mine);
    router.replace('/revivor');
  } else {
    router.replace('/onboarding');
  }
}

export async function logOut(): Promise<void> {
  if (!(await confirmAsk('Log out?', 'You can sign back in with your phone number.', 'Log out'))) return;
  // Leave even if the server can't be reached.
  await signOutBackend().catch(() => {});
  useStore.getState().signOut();
  router.replace('/');
}
