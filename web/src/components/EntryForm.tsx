"use client";

import { useState, type FormEvent, type KeyboardEvent } from "react";
import Link from "next/link";
import { useVault } from "@/lib/vault";
import { LANGUAGES, type EntryInput } from "@/lib/types";
import styles from "./EntryForm.module.css";

type Props = {
  initial: EntryInput;
  submitLabel: string;
  cancelHref: string;
  /** Saves the entry. Throw an Error to show its message above the buttons. */
  onSubmit: (input: EntryInput) => Promise<void>;
};

/** The form for adding and editing an entry. */
export function EntryForm({ initial, submitLabel, cancelHref, onSubmit }: Props) {
  const { topics } = useVault();
  const [values, setValues] = useState<EntryInput>(initial);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const set = (field: keyof EntryInput) => (e: { target: { value: string } }) =>
    setValues((v) => ({ ...v, [field]: e.target.value }));

  // Tab inside the code box types two spaces instead of jumping to the next field.
  // (Esc then Tab still leaves the box, for keyboard users.)
  const [tabTraps, setTabTraps] = useState(true);
  const handleCodeKeys = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Escape") return setTabTraps(false);
    if (e.key !== "Tab" || !tabTraps || e.shiftKey) return;
    e.preventDefault();
    const el = e.currentTarget;
    const { selectionStart: start, selectionEnd: end } = el;
    const code = values.code.slice(0, start) + "  " + values.code.slice(end);
    setValues((v) => ({ ...v, code }));
    requestAnimationFrame(() => el.setSelectionRange(start + 2, start + 2));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (!values.title.trim()) return setError("Give the entry a title.");
    if (!values.topicId) return setError("Pick a topic.");
    if (!values.code.trim()) return setError("Paste in the code.");
    setSaving(true);
    try {
      await onSubmit(values);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the entry.");
      setSaving(false);
    }
  };

  return (
    <form className={styles.form} onSubmit={submit} noValidate>
      <label className={styles.wide}>
        Title <span className={styles.req}>*</span>
        <input value={values.title} onChange={set("title")} maxLength={120} placeholder="e.g. Long press to mark a task done" />
      </label>

      <label>
        Topic <span className={styles.req}>*</span>
        <select value={values.topicId} onChange={set("topicId")}>
          <option value="">Choose a topic…</option>
          {topics.map((t) => (
            <option key={t._id} value={t._id}>
              {t.name}
            </option>
          ))}
        </select>
      </label>

      <div className={styles.row}>
        <label>
          Language
          <select value={values.language} onChange={set("language")}>
            {LANGUAGES.map((lang) => (
              <option key={lang} value={lang}>
                {lang}
              </option>
            ))}
          </select>
        </label>
        <label>
          Week
          <input type="number" min={1} max={52} value={values.week} onChange={set("week")} placeholder="5" />
        </label>
      </div>

      <label className={styles.wide}>
        Code <span className={styles.req}>*</span>
        <textarea
          className={styles.code}
          value={values.code}
          onChange={set("code")}
          onKeyDown={handleCodeKeys}
          onFocus={() => setTabTraps(true)}
          rows={12}
          spellCheck={false}
          placeholder="Paste the code here"
        />
      </label>

      <label className={styles.wide}>
        Prompt
        <span className={styles.hint}>The prompt you used to get this code.</span>
        <textarea value={values.prompt} onChange={set("prompt")} rows={4} maxLength={5000} />
      </label>

      <label className={styles.wide}>
        Notes
        <span className={styles.hint}>What it does and when to use it.</span>
        <textarea value={values.notes} onChange={set("notes")} rows={4} maxLength={5000} />
      </label>

      <label className={styles.wide}>
        Tags
        <span className={styles.hint}>Separate with commas, e.g. auth, jwt, express</span>
        <input value={values.tags} onChange={set("tags")} />
      </label>

      {error && (
        <p className={`${styles.error} ${styles.wide}`} role="alert">
          {error}
        </p>
      )}

      <div className={`${styles.buttons} ${styles.wide}`}>
        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? "Saving…" : submitLabel}
        </button>
        <Link href={cancelHref} className="btn">
          Cancel
        </Link>
      </div>
    </form>
  );
}
