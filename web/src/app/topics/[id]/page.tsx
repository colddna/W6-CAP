"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useVault } from "@/lib/vault";
import { useLoad } from "@/lib/hooks";
import type { Topic } from "@/lib/types";
import { EntryGrid, StatusBox } from "@/components/ui";
import styles from "../../page.module.css";

/** One topic: its entries as cards, plus rename and delete for logged-in users. */
export default function TopicPage() {
  const { id } = useParams<{ id: string }>();
  const { canEdit, topics, topicsStatus, topicsError, reloadTopics, getEntries, version } = useVault();
  const topic = topics.find((t) => t._id === id);
  const entries = useLoad(topic ? `topic-page:${id}:${version}` : null, (signal) => getEntries(id, signal));

  if (topicsStatus === "loading") return <StatusBox kind="loading">Loading topic…</StatusBox>;
  if (topicsStatus === "error")
    return (
      <StatusBox kind="error" onRetry={reloadTopics}>
        {topicsError}
      </StatusBox>
    );
  if (!topic)
    return (
      <StatusBox kind="empty" action={<Link href="/" className="btn btn-small">Back to the Library</Link>}>
        That topic doesn&apos;t exist (it may have been deleted).
      </StatusBox>
    );

  return (
    <>
      <TopicHeader key={topic._id} topic={topic} canEdit={canEdit} />

      {entries.status === "loading" && <StatusBox kind="loading">Loading entries…</StatusBox>}
      {entries.status === "error" && (
        <StatusBox kind="error" onRetry={entries.retry}>
          {entries.error}
        </StatusBox>
      )}
      {entries.status === "ready" && entries.data.length === 0 && (
        <StatusBox
          kind="empty"
          action={
            canEdit && (
              <Link href={`/entries/new?topic=${topic._id}`} className="btn btn-primary btn-small">
                + Add the first entry
              </Link>
            )
          }
        >
          No entries in {topic.name} yet.
        </StatusBox>
      )}
      {entries.status === "ready" && entries.data.length > 0 && <EntryGrid entries={entries.data} />}
    </>
  );
}

function TopicHeader({ topic, canEdit }: { topic: Topic; canEdit: boolean }) {
  const { updateTopic, deleteTopic } = useVault();
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(topic.name);
  const [description, setDescription] = useState(topic.description);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError("The topic needs a name.");
    setBusy(true);
    setError("");
    try {
      await updateTopic(topic._id, { name: name.trim(), description: description.trim() });
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    const count = topic.entryCount;
    const warning =
      count > 0
        ? `Delete "${topic.name}" and its ${count} ${count === 1 ? "entry" : "entries"}? This can't be undone.`
        : `Delete "${topic.name}"?`;
    if (!window.confirm(warning)) return;
    setBusy(true);
    try {
      await deleteTopic(topic._id);
      router.push("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete.");
      setBusy(false);
    }
  };

  if (editing) {
    return (
      <header className={styles.header}>
        <form className={styles.renameForm} onSubmit={save}>
          <label className="visually-hidden" htmlFor="topic-name">
            Topic name
          </label>
          <input id="topic-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoFocus />
          <label className="visually-hidden" htmlFor="topic-description">
            Description
          </label>
          <textarea
            id="topic-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={300}
            rows={2}
            placeholder="What this topic covers (optional)"
          />
          {error && <p className={styles.inlineError}>{error}</p>}
          <div className={styles.actions}>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? "Saving…" : "Save"}
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => {
                setEditing(false);
                setName(topic.name);
                setDescription(topic.description);
                setError("");
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      </header>
    );
  }

  return (
    <header className={styles.header}>
      <div>
        <p className={styles.eyebrow}>
          <Link href="/">Library</Link> / Topic
        </p>
        <h1 className={styles.title}>{topic.name}</h1>
        {topic.description && <p className={styles.lead}>{topic.description}</p>}
        <p className={styles.meta}>
          {topic.entryCount} {topic.entryCount === 1 ? "entry" : "entries"}
        </p>
        {error && <p className={styles.inlineError}>{error}</p>}
      </div>
      {canEdit && (
        <div className={styles.actions}>
          <Link href={`/entries/new?topic=${topic._id}`} className="btn btn-primary">
            + Add entry
          </Link>
          <button className="btn" onClick={() => setEditing(true)}>
            Rename
          </button>
          <button className="btn btn-danger" onClick={remove} disabled={busy}>
            Delete topic
          </button>
        </div>
      )}
    </header>
  );
}
