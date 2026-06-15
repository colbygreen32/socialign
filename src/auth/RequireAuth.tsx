import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "./AuthProvider";

export default function RequireAuth({ children }: { children: React.ReactNode }) {
  const { configured, loading, user } = useAuth();
  const location = useLocation();

  if (!configured) {
    return (
      <main className="home-shell">
        <p className="create-error" role="alert">
          Cognito is not configured. Set VITE_COGNITO_* environment variables and restart the dev server.
        </p>
      </main>
    );
  }

  if (loading) {
    return (
      <main className="home-shell">
        <div className="session-loading" role="status" aria-live="polite">
          <span className="spinner session-loading-spinner" aria-hidden="true" />
          <span className="session-loading-title">Checking your session</span>
        </div>
      </main>
    );
  }

  if (!user) {
    return <Navigate replace state={{ from: location.pathname }} to="/login" />;
  }

  return children;
}
