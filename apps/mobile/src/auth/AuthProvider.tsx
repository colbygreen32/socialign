import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { getCurrentUser, signOut } from "aws-amplify/auth";
import type { User } from "@socialign/shared/types";
import { configureAmplify } from "@/auth/amplify";
import { authFetch, getAuthSession } from "@/auth/api";
import { isAuthConfigured } from "@/lib/config";

interface AuthContextValue {
  configured: boolean;
  loading: boolean;
  user: User | null;
  refreshUser: () => Promise<void>;
  signOutUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function userFromTokenPayload(payload: Record<string, unknown>, sub: string): User {
  return {
    id: sub,
    cognitoSub: sub,
    email: typeof payload.email === "string" ? payload.email : "",
    firstName: typeof payload.given_name === "string" ? payload.given_name : "User",
    lastName: typeof payload.family_name === "string" ? payload.family_name : "",
    createdAt: new Date().toISOString()
  };
}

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

    setLoading(true);

    try {
      configureAmplify();
      const session = await getAuthSession();
      const idToken = session.tokens?.idToken;
      if (!idToken) {
        setUser(null);
        return;
      }

      await getCurrentUser();

      let profileResponse: Response | null = null;
      try {
        profileResponse = await authFetch("/api/me");
      } catch {
        profileResponse = null;
      }

      if (profileResponse?.ok) {
        setUser((await profileResponse.json()) as User);
        return;
      }

      const payload = idToken.payload as Record<string, unknown>;
      const sub = typeof payload.sub === "string" ? payload.sub : "";
      if (!sub) {
        setUser(null);
        return;
      }

      setUser(userFromTokenPayload(payload, sub));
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
    () => ({ configured, loading, user, refreshUser, signOutUser }),
    [configured, loading, refreshUser, signOutUser, user]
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
