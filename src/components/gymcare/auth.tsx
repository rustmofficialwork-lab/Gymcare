import { useState, type FormEvent } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Dumbbell,
  KeyRound,
  Mail,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { liveAcceptInvitation } from "@/lib/live-data";
import { toast } from "sonner";

type AuthTab = "signin" | "signup" | "forgot";

export function AuthPage({ inviteToken }: { inviteToken?: string | undefined }) {
  const auth = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState<AuthTab>("signin");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pendingEmail, setPendingEmail] = useState("");

  async function handleSignIn(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setNotice("");
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    if (!email || !password) {
      setError("Please enter both your email and password.");
      return;
    }
    setBusy(true);
    const res = await auth.signIn(email, password);
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? "Sign-in failed.");
      return;
    }
    if (inviteToken) {
      const inv = await liveAcceptInvitation(inviteToken);
      if (inv.ok) {
        toast.success("Invitation accepted! Welcome to your gym workspace.");
        await auth.refreshAuthContext();
      } else {
        toast.error(inv.error ?? "Could not accept invitation.");
      }
    }
    toast.success("Signed in successfully.");
    await navigate({ to: "/" });
  }

  async function handleSignUp(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setNotice("");
    const form = new FormData(e.currentTarget);
    const fullName = String(form.get("fullName") ?? "").trim();
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    const confirm = String(form.get("confirmPassword") ?? "");
    if (!fullName || !email) {
      setError("Full name and email are required.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    const res = await auth.signUp(email, password, fullName);
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? "Could not create account.");
      return;
    }
    setPendingEmail(email);
    setNotice(res.message ?? "Account created.");
    if (res.signedIn) {
      if (inviteToken) {
        const inv = await liveAcceptInvitation(inviteToken);
        if (inv.ok) {
          toast.success("Invitation accepted! Welcome to your gym workspace.");
          await auth.refreshAuthContext();
        } else {
          toast.error(inv.error ?? "Could not accept invitation.");
        }
      }
      await navigate({ to: "/" });
    }
  }

  async function handleForgot(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setNotice("");
    const email = String(new FormData(e.currentTarget).get("email") ?? "").trim();
    if (!email) {
      setError("Enter your email address.");
      return;
    }
    setBusy(true);
    const res = await auth.requestPasswordReset(email);
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? "Unable to send reset email.");
      return;
    }
    setNotice("If an account exists for this email, a password reset link has been sent.");
  }

  async function handleResend() {
    if (!pendingEmail) return;
    setBusy(true);
    const res = await auth.resendVerificationEmail(pendingEmail);
    setBusy(false);
    if (res.ok) toast.success("Verification email resent.");
    else toast.error(res.error ?? "Could not resend email.");
  }

  return (
    <div className="auth-screen">
      <div className="auth-card">
        <div className="auth-brand">
          <span className="brand-mark">
            <Dumbbell size={16} />
          </span>
          <span>
            GymCare<span className="brand-ai"> AI</span>
          </span>
        </div>

        <h1>
          {tab === "signin"
            ? "Sign in to your gym"
            : tab === "signup"
              ? "Create your account"
              : "Reset your password"}
        </h1>
        <p className="muted">
          {tab === "signin"
            ? "Access your tenant-scoped gym workspace securely."
            : tab === "signup"
              ? "New accounts start with no privileged roles. Owners can register a gym for review."
              : "Enter your account email and we will send a secure password reset link."}
        </p>

        {!auth.configured && (
          <div className="notice">
            <ShieldCheck size={18} />
            <p>
              Supabase credentials are not configured in this environment. Configure{" "}
              <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> to
              enable live authentication, or explore the Demo Sandbox below.
            </p>
          </div>
        )}

        {inviteToken && (
          <div className="notice">
            <CheckCircle2 size={18} />
            <p>
              You opened a gym invitation link. Sign in or create an account using the invited email
              address to accept it.
            </p>
          </div>
        )}

        <div className="mode-tabs auth-tabs" role="tablist" aria-label="Authentication mode">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "signin"}
            className={tab === "signin" ? "selected" : ""}
            onClick={() => {
              setTab("signin");
              setError("");
              setNotice("");
            }}
          >
            <KeyRound size={14} /> Sign in
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "signup"}
            className={tab === "signup" ? "selected" : ""}
            onClick={() => {
              setTab("signup");
              setError("");
              setNotice("");
            }}
          >
            <UserPlus size={14} /> Register
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "forgot"}
            className={tab === "forgot" ? "selected" : ""}
            onClick={() => {
              setTab("forgot");
              setError("");
              setNotice("");
            }}
          >
            <Mail size={14} /> Reset
          </button>
        </div>

        {tab === "signin" && (
          <form className="member-form" onSubmit={handleSignIn}>
            <label>
              Email address
              <input
                name="email"
                type="email"
                required
                autoComplete="email"
                placeholder="you@gym.com"
              />
            </label>
            <label>
              Password
              <input
                name="password"
                type="password"
                required
                autoComplete="current-password"
                placeholder="••••••••"
              />
            </label>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            {notice && <p className="auth-success">{notice}</p>}
            <button type="submit" className="primary-button full" disabled={busy}>
              {busy ? "Signing in…" : "Sign in"} <ArrowRight size={15} />
            </button>
          </form>
        )}

        {tab === "signup" && (
          <form className="member-form" onSubmit={handleSignUp}>
            <label>
              Full name
              <input name="fullName" required maxLength={80} placeholder="Jordan Davis" />
            </label>
            <label>
              Email address
              <input
                name="email"
                type="email"
                required
                autoComplete="email"
                placeholder="you@gym.com"
              />
            </label>
            <div className="form-grid">
              <label>
                Password
                <input
                  name="password"
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  placeholder="Min. 8 chars"
                />
              </label>
              <label>
                Confirm password
                <input
                  name="confirmPassword"
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  placeholder="Repeat password"
                />
              </label>
            </div>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            {notice && (
              <div className="auth-success">
                <p>{notice}</p>
                {pendingEmail && (
                  <button
                    type="button"
                    className="subtle-button"
                    onClick={handleResend}
                    disabled={busy}
                  >
                    Resend verification email
                  </button>
                )}
              </div>
            )}
            <button type="submit" className="primary-button full" disabled={busy}>
              {busy ? "Creating account…" : "Create account"} <ArrowRight size={15} />
            </button>
          </form>
        )}

        {tab === "forgot" && (
          <form className="member-form" onSubmit={handleForgot}>
            <label>
              Account email
              <input
                name="email"
                type="email"
                required
                autoComplete="email"
                placeholder="you@gym.com"
              />
            </label>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            {notice && <p className="auth-success">{notice}</p>}
            <button type="submit" className="primary-button full" disabled={busy}>
              {busy ? "Sending…" : "Send reset link"} <Mail size={15} />
            </button>
          </form>
        )}

        <div className="auth-divider">
          <span>or</span>
        </div>

        <button
          type="button"
          className="secondary-button full"
          onClick={async () => {
            auth.enterDemoMode();
            await navigate({ to: "/" });
          }}
        >
          <Building2 size={15} /> Explore fictional demo sandbox
        </button>

        <p className="auth-footnote">
          <ShieldCheck size={13} /> Demo mode uses fictional data only and is not production
          authentication.
        </p>
      </div>
    </div>
  );
}

export function ResetPasswordPage() {
  const auth = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    const form = new FormData(e.currentTarget);
    const password = String(form.get("password") ?? "");
    const confirm = String(form.get("confirmPassword") ?? "");
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    const res = await auth.updatePassword(password);
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? "Could not update password.");
      return;
    }
    setDone(true);
    toast.success("Password updated successfully.");
  }

  return (
    <div className="auth-screen">
      <div className="auth-card">
        <div className="auth-brand">
          <span className="brand-mark">
            <Dumbbell size={16} />
          </span>
          <span>
            GymCare<span className="brand-ai"> AI</span>
          </span>
        </div>
        <h1>Choose a new password</h1>
        <p className="muted">Enter a strong password (at least 8 characters) for your account.</p>

        {done ? (
          <div className="member-form">
            <div className="notice">
              <CheckCircle2 size={18} />
              <p>Your password has been updated. You can now return to your workspace.</p>
            </div>
            <button
              type="button"
              className="primary-button full"
              onClick={() => navigate({ to: "/" })}
            >
              Go to workspace <ArrowRight size={15} />
            </button>
          </div>
        ) : (
          <form className="member-form" onSubmit={handleSubmit}>
            <label>
              New password
              <input
                name="password"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
              />
            </label>
            <label>
              Confirm new password
              <input
                name="confirmPassword"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
              />
            </label>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <button type="submit" className="primary-button full" disabled={busy}>
              {busy ? "Updating…" : "Update password"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
