"use client";

import { useParams, useRouter } from "next/navigation";
import { useVault } from "@/lib/vault";
import { useLoad } from "@/lib/hooks";
import { EntryForm } from "@/components/EntryForm";
import { RequireUser, StatusBox } from "@/components/ui";
import styles from "../../../page.module.css";

export default function EditEntryPage() {
  return (
    <RequireUser>
      <EditEntry />
    </RequireUser>
  );
}

function EditEntry() {
  const { id } = useParams<{ id: string }>();
  const { getEntry, updateEntry } = useVault();
  const router = useRouter();
  // Load once; not keyed on `version`, so saving doesn't reload the form underneath us.
  const entry = useLoad(`edit:${id}`, (signal) => getEntry(id, signal));

  if (entry.status === "loading") return <StatusBox kind="loading">Loading entry…</StatusBox>;
  if (entry.status === "error")
    return (
      <StatusBox kind="error" onRetry={entry.retry}>
        {entry.error}
      </StatusBox>
    );

  const e = entry.data;
  return (
    <>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>Edit entry</p>
          <h1 className={styles.title}>{e.title}</h1>
        </div>
      </header>
      <EntryForm
        initial={{
          title: e.title,
          code: e.code,
          language: e.language,
          prompt: e.prompt,
          notes: e.notes,
          tags: e.tags.join(", "),
          week: e.week ? String(e.week) : "",
          topicId: e.topicId?._id ?? "",
        }}
        submitLabel="Save changes"
        cancelHref={`/entries/${e._id}`}
        onSubmit={async (input) => {
          await updateEntry(e._id, input);
          router.push(`/entries/${e._id}`);
        }}
      />
    </>
  );
}
