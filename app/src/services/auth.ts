
import {
  signInAnonymously,
  onAuthStateChanged,
} from 'firebase/auth';

import { auth } from './firebase';

export async function ensureFirebaseLogin() {
  if (auth.currentUser) {
    return auth.currentUser;
  }

  const result = await signInAnonymously(auth);
  return result.user;
}

export function subscribeToAuth(callback: (user: any) => void) {
  return onAuthStateChanged(auth, callback);
}
