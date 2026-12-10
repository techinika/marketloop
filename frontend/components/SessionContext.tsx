"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { User as FirebaseUser } from "firebase/auth";

import { apiFetch } from "@/lib/api";
import {
  isFirebaseConfigured,
  observeAuthState,
  signInWithGoogle,
  signOutUser,
} from "@/lib/firebase";
import type { AuthUser } from "@/types";

export type UserRole = "buyer" | "seller" | "admin";

export interface SessionUser {
  uid: string;
  name: string;
  email: string;
  phone?: string;
  savedDeliveryAddress?: string | null;
  photoUrl?: string | null;
  role: UserRole;
  isSeller: boolean;
  isAdmin: boolean;
  authMode: "firebase" | "instant";
}

interface InstantAccount {
  uid: string;
  name: string;
  email: string;
  phone?: string;
  savedDeliveryAddress?: string | null;
  role: UserRole;
}

const SESSION_KEY = "handi_account_session_v1";

function readInstantAccount(): InstantAccount | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as InstantAccount;
  } catch {
    return null;
  }
}

function writeInstantAccount(account: InstantAccount | null): void {
  if (typeof window === "undefined") return;
  try {
    if (!account) window.localStorage.removeItem(SESSION_KEY);
    else window.localStorage.setItem(SESSION_KEY, JSON.stringify(account));
  } catch {
    // Ignore storage errors
  }
}

export interface ProfilePatch {
  name?: string;
  isSeller?: boolean;
  savedDeliveryAddress?: string | null;
}

interface SessionContextValue {
  user: SessionUser | null;
  firebaseUser: FirebaseUser | null;
  backendProfile: AuthUser | null;
  loading: boolean;
  firebaseConfigured: boolean;
  authSheetOpen: boolean;
  authIntent: UserRole;
  openAuthSheet: (intent?: UserRole) => void;
  closeAuthSheet: () => void;
  continueWithGoogle: (preferredRole?: UserRole) => Promise<void>;
  signInInstant: (input: { name: string; emailOrPhone: string; role: UserRole }) => void;
  upgradeRole: (role: UserRole) => Promise<void>;
  refreshProfile: () => Promise<AuthUser | null>;
  updateProfile: (patch: ProfilePatch) => Promise<AuthUser | null>;
  saveDeliveryAddress: (address: string | null) => Promise<void>;
  signOut: () => Promise<void>;
}

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const firebaseConfigured = useMemo(() => isFirebaseConfigured(), []);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [backendProfile, setBackendProfile] = useState<AuthUser | null>(null);
  const [instantAccount, setInstantAccount] = useState<InstantAccount | null>(null);
  const [loading, setLoading] = useState(true);
  const [authSheetOpen, setAuthSheetOpen] = useState(false);
  const [authIntent, setAuthIntent] = useState<UserRole>("buyer");

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate instant session from localStorage
    setInstantAccount(readInstantAccount());
    if (!firebaseConfigured) {
      setLoading(false);
    }
  }, [firebaseConfigured]);

  useEffect(() => {
    if (!firebaseConfigured) return;
    return observeAuthState((nextUser) => {
      setFirebaseUser(nextUser);
      if (!nextUser) {
        setBackendProfile(null);
        setLoading(false);
      }
    });
  }, [firebaseConfigured]);

  const refreshProfile = useCallback(async (): Promise<AuthUser | null> => {
    if (!firebaseUser) return null;
    try {
      const res = await apiFetch<{ user: AuthUser }>("/auth/me");
      setBackendProfile(res.user);
      return res.user;
    } catch {
      return null;
    }
  }, [firebaseUser]);

  useEffect(() => {
    if (!firebaseUser) return;
    let cancelled = false;
    void apiFetch<{ user: AuthUser }>("/auth/me")
      .then((res) => {
        if (!cancelled) setBackendProfile(res.user);
      })
      .catch(() => {
        if (!cancelled) setBackendProfile(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [firebaseUser]);

  const user = useMemo<SessionUser | null>(() => {
    if (firebaseUser) {
      // Strictly enforce backend-verified admin flag on live Firebase sessions.
      const isAdmin = backendProfile?.isAdmin === true;
      const isSeller =
        isAdmin ||
        backendProfile?.isSeller === true ||
        (instantAccount?.uid === firebaseUser.uid && instantAccount.role === "seller");
      return {
        uid: firebaseUser.uid,
        name:
          backendProfile?.name?.trim() ||
          firebaseUser.displayName ||
          firebaseUser.email ||
          "Handi Member",
        email: backendProfile?.email ?? firebaseUser.email ?? "",
        phone: backendProfile?.phone ?? undefined,
        savedDeliveryAddress: backendProfile?.savedDeliveryAddress ?? null,
        photoUrl: backendProfile?.picture ?? firebaseUser.photoURL,
        role: isAdmin ? "admin" : isSeller ? "seller" : "buyer",
        isSeller,
        isAdmin,
        authMode: "firebase",
      };
    }
    if (instantAccount) {
      return {
        uid: instantAccount.uid,
        name: instantAccount.name,
        email: instantAccount.email,
        phone: instantAccount.phone,
        savedDeliveryAddress: instantAccount.savedDeliveryAddress ?? null,
        photoUrl: null,
        role: instantAccount.role,
        isSeller: instantAccount.role === "seller" || instantAccount.role === "admin",
        isAdmin: instantAccount.role === "admin",
        authMode: "instant",
      };
    }
    return null;
  }, [firebaseUser, backendProfile, instantAccount]);

  const openAuthSheet = useCallback((intent: UserRole = "buyer") => {
    setAuthIntent(intent);
    setAuthSheetOpen(true);
  }, []);

  const closeAuthSheet = useCallback(() => {
    setAuthSheetOpen(false);
  }, []);

  const signInInstant = useCallback(
    (input: { name: string; emailOrPhone: string; role: UserRole }) => {
      const rawContact = input.emailOrPhone.trim();
      const isEmail = rawContact.includes("@");
      const cleanName = input.name.trim() || (isEmail ? rawContact.split("@")[0]! : "Handi Member");
      const account: InstantAccount = {
        uid:
          input.role === "seller"
            ? "local-studio"
            : input.role === "admin"
              ? "super-admin"
              : `buyer-${cleanName.toLowerCase().replace(/[^a-z0-9]/g, "") || "guest"}`,
        name: cleanName,
        email: isEmail ? rawContact : `${cleanName.toLowerCase().replace(/[^a-z0-9]/g, "")}@handi.rw`,
        phone: isEmail ? undefined : rawContact,
        role: input.role,
      };
      writeInstantAccount(account);
      setInstantAccount(account);
      setAuthSheetOpen(false);
    },
    [],
  );

  const updateProfile = useCallback(
    async (patch: ProfilePatch): Promise<AuthUser | null> => {
      if (firebaseUser) {
        const res = await apiFetch<{ user: AuthUser }>("/auth/me", {
          method: "PATCH",
          body: JSON.stringify(patch),
        });
        setBackendProfile(res.user);
        return res.user;
      }
      if (instantAccount) {
        const next: InstantAccount = {
          ...instantAccount,
          ...(patch.name !== undefined ? { name: patch.name.trim() || instantAccount.name } : {}),
          ...(patch.isSeller !== undefined && instantAccount.role !== "admin"
            ? { role: patch.isSeller ? "seller" : "buyer" }
            : {}),
          ...(patch.savedDeliveryAddress !== undefined
            ? { savedDeliveryAddress: patch.savedDeliveryAddress }
            : {}),
        };
        writeInstantAccount(next);
        setInstantAccount(next);
      }
      return null;
    },
    [firebaseUser, instantAccount],
  );

  const continueWithGoogle = useCallback(
    async (preferredRole: UserRole = "buyer") => {
      if (firebaseConfigured) {
        await signInWithGoogle();
        // Clear any leftover local preview account so roles come strictly from backend.
        writeInstantAccount(null);
        setInstantAccount(null);
        if (preferredRole === "seller") {
          try {
            const res = await apiFetch<{ user: AuthUser }>("/auth/me", {
              method: "PATCH",
              body: JSON.stringify({ isSeller: true }),
            });
            setBackendProfile(res.user);
          } catch {
            // Non-fatal; user can still activate seller mode from Studio/Account.
          }
        }
        setAuthSheetOpen(false);
        return;
      }

      // Seamless instant Google-style profile when Firebase client keys aren't configured in preview.
      signInInstant({
        name:
          preferredRole === "admin"
            ? "Platform Admin"
            : preferredRole === "seller"
              ? "Your Craft Studio"
              : "Aline Buyer",
        emailOrPhone:
          preferredRole === "admin"
            ? "admin@handi.studio"
            : preferredRole === "seller"
              ? "studio@handi.studio"
              : "member@handi.studio",
        role: preferredRole,
      });
    },
    [firebaseConfigured, signInInstant],
  );

  const upgradeRole = useCallback(
    async (role: UserRole) => {
      if (firebaseUser) {
        if (role === "admin") {
          throw new Error("Administrator access must be granted by a platform administrator.");
        }
        await updateProfile({ isSeller: role === "seller" });
        return;
      }
      if (instantAccount) {
        const next: InstantAccount = {
          ...instantAccount,
          role,
          uid: role === "seller" && instantAccount.uid.startsWith("buyer-") ? "local-studio" : instantAccount.uid,
        };
        writeInstantAccount(next);
        setInstantAccount(next);
      }
    },
    [instantAccount, firebaseUser, updateProfile],
  );

  const saveDeliveryAddress = useCallback(
    async (address: string | null) => {
      const cleaned = address?.trim() ? address.trim().slice(0, 300) : null;
      await updateProfile({ savedDeliveryAddress: cleaned });
    },
    [updateProfile],
  );

  const signOut = useCallback(async () => {
    writeInstantAccount(null);
    setInstantAccount(null);
    setBackendProfile(null);
    if (firebaseConfigured && firebaseUser) {
      await signOutUser();
    }
    setAuthSheetOpen(false);
  }, [firebaseConfigured, firebaseUser]);

  const value = useMemo(
    () => ({
      user,
      firebaseUser,
      backendProfile,
      loading,
      firebaseConfigured,
      authSheetOpen,
      authIntent,
      openAuthSheet,
      closeAuthSheet,
      continueWithGoogle,
      signInInstant,
      upgradeRole,
      refreshProfile,
      updateProfile,
      saveDeliveryAddress,
      signOut,
    }),
    [
      user,
      firebaseUser,
      backendProfile,
      loading,
      firebaseConfigured,
      authSheetOpen,
      authIntent,
      openAuthSheet,
      closeAuthSheet,
      continueWithGoogle,
      signInInstant,
      upgradeRole,
      refreshProfile,
      updateProfile,
      saveDeliveryAddress,
      signOut,
    ],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession must be used within <SessionProvider>");
  return ctx;
}
