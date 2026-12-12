"use client";

import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useVault } from "@/lib/vault";
import { EntryForm } from "@/components/EntryForm";
import { RequireUser, StatusBox } from "@/components/ui";
import styles from "../../page.module.css";

export default function NewEntryPage() {
  return (
    <RequireUser>
      {/* useSearchParams needs a Suspense boundary in Next 16, or the build fails. */}
      <Suspense fallback={<StatusBox kind="loading">Loading…</StatusBox>}>
        <NewEntry />
      </Suspense>
    </RequireUser>
  );
}

function NewEntry() {
  const { createEntry, topics, topicsStatus } = useVault();
  const router = useRouter();
  // "+ Add entry" under a topic links here with ?topic=<id>, so that topic is already chosen.
  const topicFromUrl = useSearchParams().get("topic") ?? "";

  if (topicsStatus !== "ready") return <StatusBox kind="loading">Loading topics…</StatusBox>;

  const topicId = topics.some((t) => t._id === topicFromUrl) ? topicFromUrl : "";

  return (
    <>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>New entry</p>
          <h1 className={styles.title}>Save something you learned</h1>
        </div>
      </header>
      <EntryForm
        initial={{ title: "", code: "", language: "js", prompt: "", notes: "", tags: "", week: "", topicId }}
        submitLabel="Save entry"
        cancelHref={topicId ? `/topics/${topicId}` : "/"}
        onSubmit={async (input) => {
          const entry = await createEntry(input);
          router.push(`/entries/${entry._id}`);
        }}
      />
    </>
  );
}
