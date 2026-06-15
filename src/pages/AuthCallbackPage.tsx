import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { fetchAuthSession } from "aws-amplify/auth";
import { configureAmplify } from "../auth/amplify";
import { useAuth } from "../auth/AuthProvider";

export default function AuthCallbackPage() {
  const navigate = useNavigate();
  const { refreshUser } = useAuth();
  const [error, setError] = useState("");

  useEffect(() => {
    configureAmplify();
    fetchAuthSession()
      .then(async (session) => {
        if (!session.tokens?.idToken) {
          throw new Error("No session was created.");
        }

        await refreshUser();
        navigate("/", { replace: true });
      })
      .catch(() => {
        setError("Sign in could not be completed. Try again.");
      });
  }, [navigate, refreshUser]);

  if (error) {
    return (
      <main className="auth-shell">
        <p className="create-error" role="alert">
          {error}
        </p>
      </main>
    );
  }

  return (
    <main className="auth-shell">
      <div className="session-loading" role="status" aria-live="polite">
        <span className="spinner session-loading-spinner" aria-hidden="true" />
        <span className="session-loading-title">Finishing sign in</span>
      </div>
    </main>
  );
}
