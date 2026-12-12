"use client";

import { createContext, useCallback, useContext, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { apiFetch } from "./api";
import type { User } from "./types";

/**
 * Who is using the site:
 * - loading: not read from the browser yet (first render)
 * - out:     nobody; send them to /login
 * - guest:   browsing the showcase vault, read-only
 * - user:    logged in with a token; can add, edit and delete
 */
export type Session =
  | { mode: "loading" }
  | { mode: "out" }
  | { mode: "guest" }
  | { mode: "user"; token: string; user: User };

const KEY = "codevault.session";
const NOTICE_KEY = "codevault.notice";

// --- A tiny store over localStorage, read with useSyncExternalStore ---

const listeners = new Set<() => void>();
let cachedRaw: string | null | undefined;
let cachedSession: Session = { mode: "out" };

function parse(raw: string | null): Session {
  if (!raw) return { mode: "out" };
  try {
    const s = JSON.parse(raw);
    if (s.mode === "guest") return { mode: "guest" };
    if (s.mode === "user" && typeof s.token === "string" && s.user) {
      // Treat an expired token as logged out instead of waiting for a 401.
      const exp = tokenExpiry(s.token);
      if (exp && exp < Date.now()) return { mode: "out" };
      return { mode: "user", token: s.token, user: s.user };
    }
  } catch {}
  return { mode: "out" };
}

function tokenExpiry(token: string): number | null {
  try {
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return typeof payload.exp === "number" ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
}

function getSnapshot(): Session {
  const raw = localStorage.getItem(KEY);
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedSession = parse(raw);
  }
  return cachedSession;
}

const LOADING: Session = { mode: "loading" };
function getServerSnapshot(): Session {
  return LOADING;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  // Logging in or out in another tab updates this one too.
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function save(session: Session | null) {
  if (session) localStorage.setItem(KEY, JSON.stringify(session));
  else localStorage.removeItem(KEY);
  listeners.forEach((l) => l());
}

/** A one-time message for the login page, like "Your session expired". */
export function setNotice(message: string) {
  sessionStorage.setItem(NOTICE_KEY, message);
}
export function peekNotice(): string | null {
  return sessionStorage.getItem(NOTICE_KEY);
}
export function clearNotice() {
  sessionStorage.removeItem(NOTICE_KEY);
}

// --- React context ---

type SessionContextValue = {
  session: Session;
  login: (email: string, password: string) => Promise<void>;
  signup: (name: string, email: string, password: string) => Promise<void>;
  continueAsGuest: () => void;
  logout: () => void;
};

const SessionContext = createContext<SessionContextValue | null>(null);

type AuthResponse = { token: string; user: User };

export function SessionProvider({ children }: { children: ReactNode }) {
  const session = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const login = useCallback(async (email: string, password: string) => {
    const { token, user } = await apiFetch<AuthResponse>("/api/auth/login", {
      method: "POST",
      body: { email, password },
    });
    save({ mode: "user", token, user });
  }, []);

  const signup = useCallback(async (name: string, email: string, password: string) => {
    const { token, user } = await apiFetch<AuthResponse>("/api/auth/signup", {
      method: "POST",
      body: { name, email, password },
    });
    save({ mode: "user", token, user });
  }, []);

  const continueAsGuest = useCallback(() => save({ mode: "guest" }), []);
  // Ends the session on the server too, so a copy of the token stops working (not just this
  // browser's copy). The browser is cleared right away; the request finishes in the background,
  // and a failure (offline, token already expired) changes nothing for the user.
  const logout = useCallback(() => {
    const current = getSnapshot();
    if (current.mode === "user") {
      apiFetch("/api/auth/logout", { method: "POST", token: current.token }).catch(() => {});
    }
    save(null);
  }, []);

  const value = useMemo(
    () => ({ session, login, signup, continueAsGuest, logout }),
    [session, login, signup, continueAsGuest, logout]
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession must be used inside <SessionProvider>");
  return ctx;
}
