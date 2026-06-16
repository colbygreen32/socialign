import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { getCurrentUser, signOut } from "aws-amplify/auth";
import type { User } from "@socialign/shared/types";
import { authFetch, getAuthSession } from "./api";
import { configureAmplify, isAuthConfigured } from "./amplify";

interface AuthContextValue {
  configured: boolean;
  loading: boolean;
  user: User | null;
  refreshUser: () => Promise<void>;
  signOutUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const configured = isAuthConfigured();
  const [loading, setLoading] = useState(configured);
  const [user, setUser] = useState<User | null>(null);

  const refreshUser = useCallback(async () => {
    if (!configured) {
      setUser(null);
      setLoading(false);
      return;
    }

    try {
      configureAmplify();
      const session = await getAuthSession();
      if (!session.tokens?.idToken) {
        setUser(null);
        return;
      }

      await getCurrentUser();
      const response = await authFetch("/api/me");
      if (!response.ok) {
        throw new Error("Could not load user profile.");
      }

      setUser((await response.json()) as User);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [configured]);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const signOutUser = useCallback(async () => {
    if (configured) {
      configureAmplify();
      await signOut();
    }
    setUser(null);
  }, [configured]);

  const value = useMemo(
    () => ({
      configured,
      loading,
      user,
      refreshUser,
      signOutUser
    }),
    [configured, loading, user, refreshUser, signOutUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within AuthProvider.");
  }

  return context;
}
