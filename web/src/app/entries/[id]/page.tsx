"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useVault } from "@/lib/vault";
import { useLoad } from "@/lib/hooks";
import { CodeBlock, CopyButton, StatusBox } from "@/components/ui";
import styles from "../../page.module.css";

/** One entry: the code (with Copy), the prompt that produced it, and the notes. */
export default function EntryPage() {
  const { id } = useParams<{ id: string }>();
  const { canEdit, getEntry, deleteEntry, version } = useVault();
  const router = useRouter();
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const entry = useLoad(deleting ? null : `entry:${canEdit}:${id}:${version}`, (signal) => getEntry(id, signal));

  if (deleting) return <StatusBox kind="loading">Deleting…</StatusBox>;
  if (entry.status === "loading") return <StatusBox kind="loading">Loading entry…</StatusBox>;
  if (entry.status === "error") {
    const notFound = /not found/i.test(entry.error);
    return (
      <StatusBox
        kind={notFound ? "empty" : "error"}
        onRetry={notFound ? undefined : entry.retry}
        action={notFound && <Link href="/" className="btn btn-small">Back to the Library</Link>}
      >
        {notFound ? "That entry doesn't exist (it may have been deleted)." : entry.error}
      </StatusBox>
    );
  }

  const e = entry.data;
  const topicId = e.topicId?._id;

  const remove = async () => {
    if (!window.confirm(`Delete "${e.title}"? This can't be undone.`)) return;
    setDeleting(true);
    try {
      await deleteEntry(e._id);
      router.push(topicId ? `/topics/${topicId}` : "/");
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Could not delete.");
      setDeleting(false);
    }
  };

  return (
    <article>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>
            <Link href="/">Library</Link>
            {e.topicId && (
              <>
                {" / "}
                <Link href={`/topics/${e.topicId._id}`}>{e.topicId.name}</Link>
              </>
            )}
          </p>
          <h1 className={styles.title}>{e.title}</h1>
          <p className={styles.meta}>
            <span className={styles.lang}>{e.language}</span>
            {e.week && <span>Week {e.week}</span>}
            <span>Updated {new Date(e.updatedAt).toLocaleDateString()}</span>
          </p>
          {deleteError && <p className={styles.inlineError}>{deleteError}</p>}
        </div>
        {canEdit && (
          <div className={styles.actions}>
            <Link href={`/entries/${e._id}/edit`} className="btn">
              Edit
            </Link>
            <button className="btn btn-danger" onClick={remove}>
              Delete
            </button>
          </div>
        )}
      </header>

      <CodeBlock code={e.code} language={e.language} />

      <section className={styles.section}>
        <div className={styles.sectionHead}>
          <h2>Prompt</h2>
          {e.prompt && <CopyButtonLight text={e.prompt} />}
        </div>
        {e.prompt ? (
          <p className={`${styles.prose} ${styles.promptBox}`}>{e.prompt}</p>
        ) : (
          <p className={styles.empty}>No prompt saved for this entry.</p>
        )}
      </section>

      <section className={styles.section}>
        <div className={styles.sectionHead}>
          <h2>Notes</h2>
        </div>
        {e.notes ? <p className={styles.prose}>{e.notes}</p> : <p className={styles.empty}>No notes yet.</p>}
      </section>

      {e.tags.length > 0 && (
        <section className={styles.section}>
          <div className={styles.tags}>
            {e.tags.map((tag) => (
              <span key={tag} className={styles.tag}>
                #{tag}
              </span>
            ))}
          </div>
        </section>
      )}
    </article>
  );
}

/** The prompt sits on a light background, so its copy button uses the normal button style. */
function CopyButtonLight({ text }: { text: string }) {
  return (
    <span className="copy-light">
      <CopyButton text={text} label="Copy prompt" />
    </span>
  );
}
