"use client";

import { useState, type FormEvent, type MouseEvent } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "@/lib/session";
import { useVault } from "@/lib/vault";
import { useDebouncedValue, useLoad } from "@/lib/hooks";
import type { Topic } from "@/lib/types";
import { WeatherBadge } from "./Weather";
import { Avatar } from "./Avatar";
import styles from "./KnowledgePanel.module.css";

type Props = {
  /** Small screens only: whether the slide-in panel is showing. */
  open: boolean;
  /** Called when a link inside the panel is clicked (closes it on small screens). */
  onNavigate: () => void;
};

/**
 * The Knowledge Panel: search at the top, then the topics, each opening to show its entries.
 * It is rendered by AppShell in the root layout, so it is never unmounted between pages.
 */
export function KnowledgePanel({ open, onNavigate }: Props) {
  const { session, logout } = useSession();
  const { canEdit, topics, topicsStatus, topicsError, reloadTopics } = useVault();
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<string[]>([]);

  const toggle = (id: string) =>
    setExpanded((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));

  // Any link click inside the panel means we're going somewhere: close the drawer on phones.
  const handleClick = (e: MouseEvent) => {
    if ((e.target as HTMLElement).closest("a")) onNavigate();
  };

  return (
    <aside className={styles.panel} data-open={open} onClick={handleClick} aria-label="Knowledge Panel">
      <Link href="/" className={styles.logo}>
        <span className={styles.logoMark}>{"</>"}</span> CODE VAULT
      </Link>

      <div className={styles.searchBox}>
        <label htmlFor="vault-search" className="visually-hidden">
          Search all entries
        </label>
        <input
          id="vault-search"
          type="search"
          placeholder="Search everything…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && setQuery("")}
          maxLength={100}
          autoComplete="off"
        />
      </div>

      <div className={styles.scroll}>
        {query.trim() ? (
          <SearchResults query={query.trim()} />
        ) : (
          <nav aria-label="Topics">
            {topicsStatus === "loading" && <p className={styles.note}>Loading topics…</p>}
            {topicsStatus === "error" && (
              <div className={styles.note}>
                <p>{topicsError}</p>
                <button className="btn btn-small" onClick={reloadTopics}>
                  Retry
                </button>
              </div>
            )}
            {topicsStatus === "ready" && topics.length === 0 && (
              <p className={styles.note}>No topics yet.</p>
            )}
            {topicsStatus === "ready" && (
              <ul className={styles.topicList}>
                {topics.map((topic) => (
                  <TopicItem
                    key={topic._id}
                    topic={topic}
                    open={expanded.includes(topic._id)}
                    onToggle={() => toggle(topic._id)}
                  />
                ))}
              </ul>
            )}
            {canEdit && topicsStatus === "ready" && <AddTopic />}
          </nav>
        )}
      </div>

      {/* Weather for the city chosen in Settings (logged-in users; empty until a city is set). */}
      {session.mode === "user" && (
        <div className={styles.footerWeather}>
          <WeatherBadge />
        </div>
      )}
      <div className={styles.footer}>
        {session.mode === "user" ? (
          <>
            <Link href="/settings" className={styles.who} title="Settings">
              <Avatar name={session.user.name} size={24} /> {session.user.name}
            </Link>
            <button className={styles.footerButton} onClick={logout}>
              Log out
            </button>
          </>
        ) : (
          <>
            <Link href="/settings" className={styles.who} title="Settings">
              <span aria-hidden="true">⚙</span> Guest
            </Link>
            <Link href="/login" className={styles.footerButton}>
              Log in
            </Link>
            <Link href="/signup" className={styles.footerButton}>
              Sign up
            </Link>
          </>
        )}
      </div>
    </aside>
  );
}

function TopicItem({ topic, open, onToggle }: { topic: Topic; open: boolean; onToggle: () => void }) {
  const { canEdit, getEntries, version } = useVault();
  const pathname = usePathname();
  // Entries load only when the topic is opened, and reload after any change (version).
  const entries = useLoad(open ? `topic:${topic._id}:${version}` : null, (signal) => getEntries(topic._id, signal));
  const listId = `topic-${topic._id}`;

  return (
    <li>
      <button
        className={styles.topicButton}
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={listId}
        data-active={pathname === `/topics/${topic._id}`}
      >
        <span className={styles.chevron} aria-hidden="true">
          {open ? "▾" : "▸"}
        </span>
        <span className={styles.topicName}>{topic.name}</span>
        <span className={styles.count}>{topic.entryCount}</span>
      </button>

      {open && (
        <ul id={listId} className={styles.entryList}>
          {entries.status === "loading" && <li className={styles.note}>Loading…</li>}
          {entries.status === "error" && (
            <li className={styles.note}>
              {entries.error}{" "}
              <button className={styles.linkButton} onClick={entries.retry}>
                Retry
              </button>
            </li>
          )}
          {entries.status === "ready" && entries.data.length === 0 && (
            <li className={styles.note}>No entries yet.</li>
          )}
          {entries.status === "ready" &&
            entries.data.map((entry) => (
              <li key={entry._id}>
                <Link
                  href={`/entries/${entry._id}`}
                  className={styles.entryLink}
                  data-active={pathname === `/entries/${entry._id}`}
                >
                  {entry.title}
                </Link>
              </li>
            ))}
          <li className={styles.topicActions}>
            <Link href={`/topics/${topic._id}`} className={styles.smallLink}>
              Open topic →
            </Link>
            {canEdit && (
              <Link href={`/entries/new?topic=${topic._id}`} className={styles.smallLink}>
                + Add entry
              </Link>
            )}
          </li>
        </ul>
      )}
    </li>
  );
}

function AddTopic() {
  const { createTopic } = useVault();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const cancel = () => {
    setAdding(false);
    setName("");
    setError("");
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError("Give the topic a name.");
    setSaving(true);
    try {
      await createTopic(name.trim());
      cancel();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add the topic.");
    } finally {
      setSaving(false);
    }
  };

  if (!adding) {
    return (
      <button className={styles.addTopic} onClick={() => setAdding(true)}>
        + Add topic
      </button>
    );
  }

  return (
    <form className={styles.addTopicForm} onSubmit={submit}>
      <label htmlFor="new-topic" className="visually-hidden">
        New topic name
      </label>
      <input
        id="new-topic"
        autoFocus
        placeholder="e.g. Express & MongoDB"
        value={name}
        maxLength={60}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && cancel()}
      />
      {error && <p className={styles.error}>{error}</p>}
      <div className={styles.addTopicButtons}>
        <button type="submit" className="btn btn-primary btn-small" disabled={saving}>
          {saving ? "Adding…" : "Add"}
        </button>
        <button type="button" className={styles.linkButton} onClick={cancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function SearchResults({ query }: { query: string }) {
  const { search, version, canEdit } = useVault();
  const pathname = usePathname();
  // Debounce: only search once the user has paused typing for 300 ms.
  const debounced = useDebouncedValue(query, 300);
  const typing = debounced !== query;
  const results = useLoad(debounced ? `search:${canEdit}:${debounced}:${version}` : null, (signal) =>
    search(debounced, signal)
  );

  if (typing || results.status === "loading") {
    return <p className={styles.note}>Searching…</p>;
  }
  if (results.status === "error") {
    return (
      <div className={styles.note}>
        <p>{results.error}</p>
        <button className="btn btn-small" onClick={results.retry}>
          Retry
        </button>
      </div>
    );
  }

  const { results: hits, mode } = results.data;
  if (hits.length === 0) {
    return <p className={styles.note}>No results for &ldquo;{query}&rdquo;.</p>;
  }

  return (
    <div>
      <p className={styles.resultsHeading}>
        {hits.length} {hits.length === 1 ? "result" : "results"}
        {mode === "ranked" ? ", best match first" : " (partial matches)"}
      </p>
      <ul className={styles.results}>
        {hits.map((hit) => (
          <li key={hit._id}>
            <Link href={`/entries/${hit._id}`} className={styles.result} data-active={pathname === `/entries/${hit._id}`}>
              <span className={styles.resultTitle}>{hit.title}</span>
              <span className={styles.resultMeta}>
                {hit.topicId?.name ?? "No topic"} · {hit.language}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
