export type User = { id: string; email: string; name: string; role: string };

export type Topic = {
  _id: string;
  name: string;
  description: string;
  order: number;
  entryCount: number;
};

export type TopicRef = { _id: string; name: string } | null;

/** A short version of an entry, used in lists and search results. */
export type EntryCard = {
  _id: string;
  title: string;
  language: string;
  tags: string[];
  week?: number;
  topicId: TopicRef;
  preview: string;
  updatedAt: string;
};

export type Entry = {
  _id: string;
  title: string;
  code: string;
  language: string;
  prompt: string;
  notes: string;
  tags: string[];
  week?: number;
  topicId: TopicRef;
  createdAt: string;
  updatedAt: string;
};

export type SearchResult = {
  query: string;
  /** "ranked" = whole-word text search; "partial" = fallback "contains" match. */
  mode: "ranked" | "partial";
  results: EntryCard[];
};

export type EntryInput = {
  title: string;
  code: string;
  language: string;
  prompt: string;
  notes: string;
  tags: string;
  week: string;
  topicId: string;
};

export const LANGUAGES = ["js", "jsx", "ts", "tsx", "astro", "html", "css", "json", "bash", "text"];
