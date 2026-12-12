"use client";

import Link from "next/link";
import { useSession } from "@/lib/session";
import { useVault } from "@/lib/vault";
import { useLoad } from "@/lib/hooks";
import { EntryGrid, StatusBox } from "@/components/ui";
import styles from "./page.module.css";

/** Library: the home page. Topics at a glance, then the most recently updated entries. */
export default function LibraryPage() {
  const { session } = useSession();
  const { canEdit, topics, topicsStatus, getEntries, version } = useVault();
  const recent = useLoad(`recent:${canEdit}:${version}`, (signal) => getEntries(undefined, signal));
  const name = session.mode === "user" ? session.user.name.split(" ")[0] : null;

  return (
    <>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>Library</p>
          <h1 className={styles.title}>{name ? `Hi, ${name}` : "The showcase vault"}</h1>
          <p className={styles.lead}>
            {canEdit
              ? "Everything you've learned: the code, and the prompts that got you there. Search from the panel on the left."
              : "A read-only tour of one student's course notes. Search from the panel on the left, open any entry, and copy the code."}
          </p>
        </div>
        {canEdit && (
          <Link href="/entries/new" className="btn btn-primary">
            + New entry
          </Link>
        )}
      </header>

      {topicsStatus === "ready" && topics.length > 0 && (
        <>
          <h2 className={styles.sectionTitle}>Topics</h2>
          <ul className={styles.topicCards}>
            {topics.map((t) => (
              <li key={t._id}>
                <Link href={`/topics/${t._id}`} className={styles.topicCard}>
                  <strong>{t.name}</strong>
                  <span>
                    {t.entryCount} {t.entryCount === 1 ? "entry" : "entries"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}

      <h2 className={styles.sectionTitle}>Recently updated</h2>
      {recent.status === "loading" && <StatusBox kind="loading">Loading entries…</StatusBox>}
      {recent.status === "error" && (
        <StatusBox kind="error" onRetry={recent.retry}>
          {recent.error}
        </StatusBox>
      )}
      {recent.status === "ready" && recent.data.length === 0 && (
        <StatusBox
          kind="empty"
          action={
            canEdit && (
              <Link href="/entries/new" className="btn btn-primary btn-small">
                + Add your first entry
              </Link>
            )
          }
        >
          {canEdit ? "No entries yet. Add your first one." : "The showcase vault is empty right now."}
        </StatusBox>
      )}
      {recent.status === "ready" && recent.data.length > 0 && <EntryGrid entries={recent.data} />}
    </>
  );
}
