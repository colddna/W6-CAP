"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useVault } from "@/lib/vault";
import type { EntryCard } from "@/lib/types";
import styles from "./ui.module.css";

/** Loading, error (with Retry) and empty messages, all in one consistent box. */
export function StatusBox({
  kind,
  children,
  onRetry,
  action,
}: {
  kind: "loading" | "error" | "empty";
  children: ReactNode;
  onRetry?: () => void;
  action?: ReactNode;
}) {
  return (
    <div className={styles.status} data-kind={kind} role={kind === "error" ? "alert" : "status"}>
      <p>{children}</p>
      {onRetry && (
        <button className="btn btn-small" onClick={onRetry}>
          Retry
        </button>
      )}
      {action}
    </div>
  );
}

export function EntryGrid({ entries }: { entries: EntryCard[] }) {
  return (
    <ul className={styles.grid}>
      {entries.map((entry) => (
        <li key={entry._id}>
          <Link href={`/entries/${entry._id}`} className={styles.card}>
            <span className={styles.cardTop}>
              <span className={styles.lang}>{entry.language}</span>
              {entry.topicId && <span className={styles.cardTopic}>{entry.topicId.name}</span>}
            </span>
            <span className={styles.cardTitle}>{entry.title}</span>
            <code className={styles.preview}>{entry.preview}</code>
            {entry.tags.length > 0 && (
              <span className={styles.tags}>
                {entry.tags.map((tag) => (
                  <span key={tag} className={styles.tag}>
                    #{tag}
                  </span>
                ))}
              </span>
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** A "Copy" button that says "Copied!" for a moment after it works. */
export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  useEffect(() => {
    if (state === "idle") return;
    const timer = setTimeout(() => setState("idle"), 1800);
    return () => clearTimeout(timer);
  }, [state]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("failed");
    }
  };

  return (
    <button type="button" className={styles.copy} onClick={copy} aria-live="polite">
      {state === "copied" ? "Copied!" : state === "failed" ? "Couldn't copy" : label}
    </button>
  );
}

export function CodeBlock({ code, language }: { code: string; language: string }) {
  return (
    <div className={styles.codeBlock}>
      <div className={styles.codeBar}>
        <span>{language}</span>
        <CopyButton text={code} label="Copy code" />
      </div>
      <pre>
        <code>{code}</code>
      </pre>
    </div>
  );
}

/**
 * Wraps pages only logged-in users may use (new entry, edit entry).
 * Guests are sent to /signup. The API would refuse their changes anyway.
 */
export function RequireUser({ children }: { children: ReactNode }) {
  const { canEdit } = useVault();
  const router = useRouter();

  useEffect(() => {
    if (!canEdit) router.replace("/signup");
  }, [canEdit, router]);

  if (!canEdit) return <StatusBox kind="loading">Sign up to add your own entries…</StatusBox>;
  return <>{children}</>;
}
