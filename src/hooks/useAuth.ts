import {onAuthStateChanged, type User} from 'firebase/auth';
import {useCallback, useEffect, useState} from 'react';
import {auth, mapAuthError, signInWithGooglePopup, signOutFirebase} from '../firebase';

export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(
      auth,
      (nextUser) => {
        setUser(nextUser);
        setAuthReady(true);
      },
      () => {
        setAuthReady(true);
      },
    );
    return unsubscribe;
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    setSigningIn(true);
    try {
      const signedInUser = await signInWithGooglePopup();
      setUser(signedInUser);
    } catch (err) {
      const msg = mapAuthError(err);
      if (msg) setAuthError(msg);
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signOut = useCallback(async () => {
    setAuthError(null);
    try {
      await signOutFirebase();
      setUser(null);
    } catch (err) {
      const msg = mapAuthError(err);
      if (msg) setAuthError(msg);
    }
  }, []);

  return {
    user,
    authReady,
    signingIn,
    authError,
    signInWithGoogle,
    signOut,
    clearError: () => setAuthError(null),
  };
}
