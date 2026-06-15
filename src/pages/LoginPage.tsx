import { FormEvent, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import {
  autoSignIn,
  confirmResetPassword,
  resetPassword,
  signIn,
  signInWithRedirect,
  signUp
} from "aws-amplify/auth";
import { configureAmplify } from "../auth/amplify";
import { useAuth } from "../auth/AuthProvider";
import SocialAuthButtons from "../components/SocialAuthButtons";

function isAlreadySignedInError(error: unknown) {
  if (!(error instanceof Error)) {
    return false;
  }

  return (
    error.name === "UserAlreadyAuthenticatedException" ||
    error.message.includes("There is already a signed in user")
  );
}

type Mode = "sign-in" | "sign-up" | "forgot" | "reset";

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { refreshUser, user, loading } = useAuth();
  const redirectTo = (location.state as { from?: string } | null)?.from ?? "/";

  const [mode, setMode] = useState<Mode>("sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [confirmationCode, setConfirmationCode] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setMessage("");
    setSubmitting(true);

    try {
      configureAmplify();

      if (mode === "sign-in") {
        const result = await signIn({ username: email.trim(), password });
        if (result.isSignedIn) {
          await refreshUser();
          navigate(redirectTo, { replace: true });
        }
        return;
      }

      if (mode === "sign-up") {
        const trimmedEmail = email.trim();
        const result = await signUp({
          username: trimmedEmail,
          password,
          options: {
            userAttributes: {
              email: trimmedEmail,
              given_name: firstName.trim(),
              family_name: lastName.trim()
            },
            autoSignIn: true
          }
        });

        if (result.isSignUpComplete) {
          const signInResult = await signIn({ username: trimmedEmail, password });
          if (signInResult.isSignedIn) {
            await refreshUser();
            navigate(redirectTo, { replace: true });
          }
          return;
        }

        if (result.nextStep.signUpStep === "COMPLETE_AUTO_SIGN_IN") {
          const signInResult = await autoSignIn();
          if (signInResult.isSignedIn) {
            await refreshUser();
            navigate(redirectTo, { replace: true });
          }
          return;
        }

        throw new Error("Account created, but sign-in could not be completed. Try signing in.");
      }

      if (mode === "forgot") {
        await resetPassword({ username: email.trim() });
        setMode("reset");
        setMessage("Enter the code from your email and a new password.");
        return;
      }

      if (mode === "reset") {
        await confirmResetPassword({
          username: email.trim(),
          confirmationCode: confirmationCode.trim(),
          newPassword: password
        });
        setMode("sign-in");
        setMessage("Password updated. Sign in with your new password.");
      }
    } catch (submitError) {
      if (isAlreadySignedInError(submitError)) {
        await refreshUser();
        navigate(redirectTo, { replace: true });
        return;
      }

      setError(submitError instanceof Error ? submitError.message : "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSocialSignIn(provider: "Google" | "Apple") {
    setError("");
    try {
      configureAmplify();
      await signInWithRedirect({ provider });
    } catch (socialError) {
      if (isAlreadySignedInError(socialError)) {
        await refreshUser();
        navigate(redirectTo, { replace: true });
        return;
      }

      setError(socialError instanceof Error ? socialError.message : "Social sign in failed.");
    }
  }

  if (loading) {
    return (
      <main className="auth-shell">
        <div className="session-loading" role="status" aria-live="polite">
          <span className="spinner session-loading-spinner" aria-hidden="true" />
          <span className="session-loading-title">Checking your session</span>
        </div>
      </main>
    );
  }

  if (user) {
    return <Navigate replace to={redirectTo} />;
  }

  return (
    <main className="auth-shell">
      <section className="auth-card">
        <p className="eyebrow">Socialign</p>
        <h1>{mode === "sign-up" ? "Create your account" : "Sign in to practice"}</h1>
        <p className="auth-copy">Use email or continue with Google or Apple.</p>

        {error ? (
          <p className="create-error" role="alert">
            {error}
          </p>
        ) : null}
        {message ? <p className="auth-message">{message}</p> : null}

        <form className="auth-form" onSubmit={handleSubmit}>
          {mode === "sign-up" ? (
            <div className="auth-field-row">
              <label className="auth-field">
                <span>First name</span>
                <input autoComplete="given-name" onChange={(event) => setFirstName(event.target.value)} required value={firstName} />
              </label>
              <label className="auth-field">
                <span>Last name</span>
                <input autoComplete="family-name" onChange={(event) => setLastName(event.target.value)} required value={lastName} />
              </label>
            </div>
          ) : null}

          {mode !== "reset" ? (
            <label className="auth-field">
              <span>Email</span>
              <input autoComplete="email" onChange={(event) => setEmail(event.target.value)} required type="email" value={email} />
            </label>
          ) : null}

          {mode === "sign-in" || mode === "sign-up" || mode === "reset" ? (
            <label className="auth-field">
              <span>{mode === "reset" ? "New password" : "Password"}</span>
              <input
                autoComplete={mode === "sign-up" || mode === "reset" ? "new-password" : "current-password"}
                onChange={(event) => setPassword(event.target.value)}
                required
                type="password"
                value={password}
              />
            </label>
          ) : null}

          {mode === "reset" ? (
            <label className="auth-field">
              <span>Verification code</span>
              <input onChange={(event) => setConfirmationCode(event.target.value)} required value={confirmationCode} />
            </label>
          ) : null}

          <button className="primary-action auth-submit" disabled={submitting} type="submit">
            {submitting
              ? "Working..."
              : mode === "sign-in"
                ? "Sign in"
                : mode === "sign-up"
                  ? "Create account"
                  : mode === "forgot"
                    ? "Send reset code"
                    : "Reset password"}
          </button>
        </form>

        {mode === "sign-in" || mode === "sign-up" ? (
          <>
            <div className="auth-divider">
              <span>or</span>
            </div>
            <SocialAuthButtons
              disabled={submitting}
              onApple={() => handleSocialSignIn("Apple")}
              onGoogle={() => handleSocialSignIn("Google")}
            />
          </>
        ) : null}

        <div className="auth-links">
          {mode === "sign-in" ? (
            <>
              <button className="text-button" onClick={() => setMode("sign-up")} type="button">
                Create account
              </button>
              <button className="text-button" onClick={() => setMode("forgot")} type="button">
                Forgot password?
              </button>
            </>
          ) : (
            <button className="text-button" onClick={() => setMode("sign-in")} type="button">
              Back to sign in
            </button>
          )}
        </div>
      </section>
    </main>
  );
}
