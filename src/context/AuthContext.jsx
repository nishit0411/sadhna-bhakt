import { createContext, useCallback, useContext, useEffect, useState } from "react";
import * as authService from "../services/authService";
import { uploadPendingAvatar } from "../services/avatarService";
import { supabase, isSupabaseConfigured } from "../lib/supabaseClient";
import { isAdminRole, SUB_ADMIN, SUPER_ADMIN } from "../utils/roles";

const AuthContext = createContext(null);

// Remembers, per browser, that someone has registered or signed in here
// before — used only to decide whether to keep showing "Create an account"
// on this device, never as an authorization signal.
const HAS_ACCOUNT_KEY = "sadhanaBhakti:hasAccount";

function markHasAccount() {
  try {
    localStorage.setItem(HAS_ACCOUNT_KEY, "true");
  } catch {
    // Storage unavailable (private mode, etc.) — the register link will
    // just keep showing, which is the safe fallback.
  }
}

function clearHasAccount() {
  try {
    localStorage.removeItem(HAS_ACCOUNT_KEY);
  } catch {
    // Nothing to clean up if storage was never usable.
  }
}

function readHasAccount() {
  try {
    return localStorage.getItem(HAS_ACCOUNT_KEY) === "true";
  } catch {
    return false;
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [hasAccountOnDevice, setHasAccountOnDevice] = useState(readHasAccount);

  useEffect(() => {
    let active = true;
    // 1. Instant: signed in on this device before → show the app right away
    //    with the last saved profile (no waiting for the network).
    authService
      .getCachedSessionUser()
      .then((cached) => {
        if (active && cached) {
          setUser(cached);
          setIsLoading(false);
        }
      })
      .catch(() => {});
    // 2. Then confirm with the server and load the latest profile.
    authService
      .getSession()
      .then((sessionUser) => {
        if (!active) return;
        setUser(sessionUser);
        if (sessionUser) {
          markHasAccount();
          setHasAccountOnDevice(true);
        }
      })
      .finally(() => active && setIsLoading(false));

    // Keep the app's user in sync with Supabase's own session changes —
    // token refresh, sign-out in another tab, or the redirect back from an
    // email confirmation link.
    if (!isSupabaseConfigured) {
      return () => {
        active = false;
      };
    }
    const { data: subscription } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || !session) {
        setUser(null);
        return;
      }
      // The hourly token refresh doesn't change who is signed in — don't
      // re-load the profile (a failed re-load used to sign people out).
      if (event === "TOKEN_REFRESHED") return;
      authService.getSession().then(setUser);
    });
    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  // A photo chosen at sign-up is uploaded the first time that user signs in on this device.
  const attachPendingPhoto = useCallback((signedInUser) => {
    uploadPendingAvatar(signedInUser)
      .then((avatarUrl) => {
        if (!avatarUrl) return;
        setUser((prev) => {
          const next = prev && prev.id === signedInUser.id ? { ...prev, avatarUrl } : prev;
          authService.rememberOwnProfile(next);
          return next;
        });
      })
      .catch(() => {
        // Photo upload is best effort — they can add one from My Profile.
      });
  }, []);

  const login = useCallback(async (credentials) => {
    const loggedInUser = await authService.login(credentials);
    authService.rememberOwnProfile(loggedInUser);
    setUser(loggedInUser);
    attachPendingPhoto(loggedInUser);
    markHasAccount();
    setHasAccountOnDevice(true);
    return loggedInUser;
  }, [attachPendingPhoto]);

  const register = useCallback(async (form) => {
    const result = await authService.register(form);
    markHasAccount();
    setHasAccountOnDevice(true);
    if (result?.pendingEmailConfirmation) return result;
    setUser(result);
    return result;
  }, []);

  const loginAs = useCallback(async (userId) => {
    const loggedInUser = await authService.loginAs(userId);
    setUser(loggedInUser);
    markHasAccount();
    setHasAccountOnDevice(true);
    return loggedInUser;
  }, []);

  const logout = useCallback(async () => {
    await authService.logout();
    setUser(null);
    clearHasAccount();
    setHasAccountOnDevice(false);
  }, []);

  // Signs the just-registered user back out so they land on the Login page
  // as a fresh sign-in, without forgetting that this device already has an
  // account — unlike logout(), which intentionally clears that.
  const endSessionAfterRegistration = useCallback(async () => {
    try {
      await authService.logout();
    } catch {
      // The account was already created successfully at this point — a
      // sign-out hiccup (network blip, etc.) shouldn't strand the new
      // devotee on the register page. Clearing local state below is enough
      // for the Login page to treat them as signed out either way.
    }
    setUser(null);
  }, []);

  const updateProfile = useCallback(async (updates) => {
    const updated = await authService.updateProfile(user.id, updates);
    authService.rememberOwnProfile(updated);
    setUser(updated);
    return updated;
  }, [user]);

  // Profile photo changed (uploaded/removed via avatarService) — update in place.
  const setAvatarUrl = useCallback((avatarUrl) => {
    setUser((prev) => {
      const next = prev ? { ...prev, avatarUrl } : prev;
      authService.rememberOwnProfile(next);
      return next;
    });
  }, []);

  const value = {
    user,
    isAuthenticated: Boolean(user),
    isLoading,
    isAdmin: isAdminRole(user?.role), // Super Admin or Sub Admin
    isSuperAdmin: user?.role === SUPER_ADMIN,
    isReadOnlyAdmin: user?.role === SUB_ADMIN, // view only: hide every edit control
    hasAccountOnDevice,
    login,
    register,
    loginAs,
    logout,
    endSessionAfterRegistration,
    updateProfile,
    setAvatarUrl,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within an AuthProvider");
  return ctx;
}
