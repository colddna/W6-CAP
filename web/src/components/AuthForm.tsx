"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { clearNotice, peekNotice, useSession } from "@/lib/session";
import styles from "./AuthForm.module.css";

/** The login and sign-up forms, plus the "Continue as guest" button. */
export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const { login, signup, continueAsGuest } = useSession();
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  // e.g. "Your session expired", left by the app before it sent us here. Shown once.
  // AppShell only renders this form in the browser, so sessionStorage is available.
  const [notice] = useState(peekNotice);
  useEffect(clearNotice, []);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const isSignup = mode === "signup";

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (isSignup && !name.trim()) return setError("Please enter your name.");
    if (!email.trim() || !password) return setError("Please enter your email and password.");
    if (isSignup && password.length < 8) return setError("Password must be at least 8 characters.");

    setBusy(true);
    try {
      if (isSignup) await signup(name.trim(), email.trim(), password);
      else await login(email.trim(), password);
      router.replace("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setBusy(false);
    }
  };

  const guest = () => {
    continueAsGuest();
    router.replace("/");
  };

  return (
    <div className={styles.card}>
      <div className={styles.brand}>
        <span className={styles.mark}>{"</>"}</span>
        <span>CODE VAULT</span>
      </div>
      <h1>{isSignup ? "Create your vault" : "Welcome back"}</h1>
      <p className={styles.lead}>
        {isSignup
          ? "Save the code you learned and the prompts that got you there."
          : "Log in to add, edit and search your entries."}
      </p>

      {notice && <p className={styles.notice}>{notice}</p>}

      <form onSubmit={submit} className={styles.form} noValidate>
        {isSignup && (
          <label>
            Name
            <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={60} />
          </label>
        )}
        <label>
          Email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" maxLength={254} />
        </label>
        <label>
          Password
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            maxLength={72}
            autoComplete={isSignup ? "new-password" : "current-password"}
          />
          {isSignup && <span className={styles.hint}>8 to 72 characters</span>}
        </label>

        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}

        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? "Please wait…" : isSignup ? "Sign up" : "Log in"}
        </button>
      </form>

      <div className={styles.divider}>
        <span>or</span>
      </div>

      <button type="button" className="btn" onClick={guest}>
        Continue as guest
      </button>
      <p className={styles.guestNote}>Guests can browse and search the showcase vault, but can&apos;t add entries.</p>

      <p className={styles.switch}>
        {isSignup ? (
          <>
            Already have an account? <Link href="/login">Log in</Link>
          </>
        ) : (
          <>
            New here? <Link href="/signup">Create an account</Link>
          </>
        )}
      </p>
    </div>
  );
}
