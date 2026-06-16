type SocialAuthButtonsProps = {
  onGoogle: () => void;
  onApple: () => void;
  disabled?: boolean;
};

function GoogleIcon() {
  return (
    <svg aria-hidden="true" className="auth-social-icon" viewBox="0 0 24 24">
      <path
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
        fill="#4285F4"
      />
      <path
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
        fill="#34A853"
      />
      <path
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
        fill="#FBBC05"
      />
      <path
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
        fill="#EA4335"
      />
    </svg>
  );
}

function AppleIcon() {
  return (
    <svg aria-hidden="true" className="auth-social-icon auth-social-icon--apple" viewBox="0 0 24 24">
      <path
        d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.48-.12-1.08.507-2.25 1.23-3.04.77-.84 2.12-1.48 2.934-1.52zM20.64 17.07c-.577 1.24-.85 1.8-1.588 2.91-1.03 1.56-2.48 3.5-4.28 3.51-1.6.01-2.01-1.03-4.18-1.02-2.17.01-2.63 1.04-4.23 1.03-1.8-.01-3.18-1.67-4.21-3.23-2.89-4.18-3.2-9.08-1.41-11.68 1.27-1.84 3.28-2.92 5.16-2.92 1.92 0 3.13 1.04 4.72 1.04 1.54 0 2.48-1.05 4.7-1.05 1.68 0 3.45.92 4.72 2.38-4.15 2.26-3.47 8.14.81 9.93z"
        fill="currentColor"
      />
    </svg>
  );
}

export default function SocialAuthButtons({ onGoogle, onApple, disabled = false }: SocialAuthButtonsProps) {
  return (
    <div className="auth-social">
      <button
        className="auth-social-button auth-social-button--google"
        disabled={disabled}
        onClick={onGoogle}
        type="button"
      >
        <GoogleIcon />
        Continue with Google
      </button>
      <button
        className="auth-social-button auth-social-button--apple"
        disabled={disabled}
        onClick={onApple}
        type="button"
      >
        <AppleIcon />
        Continue with Apple
      </button>
    </div>
  );
}
