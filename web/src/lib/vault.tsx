"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, ApiError } from "./api";
import { setNotice, useSession } from "./session";
import type { Entry, EntryCard, EntryInput, SearchResult, Topic, Weather, WeatherLocation } from "./types";

type Status = "loading" | "ready" | "error";

type VaultContextValue = {
  /** True for a logged-in user; false for a guest (read-only). */
  canEdit: boolean;
  topics: Topic[];
  topicsStatus: Status;
  topicsError: string;
  reloadTopics: () => void;
  /** Goes up by one after every change, so lists that are on screen know to refetch. */
  version: number;

  // Reads: logged-in users read their own vault, guests read the showcase vault.
  getEntries: (topicId?: string, signal?: AbortSignal) => Promise<EntryCard[]>;
  getEntry: (id: string, signal?: AbortSignal) => Promise<Entry>;
  search: (q: string, signal?: AbortSignal) => Promise<SearchResult>;

  // Writes: logged-in users only. The API refuses them without a token anyway.
  createTopic: (name: string) => Promise<Topic>;
  updateTopic: (id: string, fields: { name?: string; description?: string }) => Promise<Topic>;
  deleteTopic: (id: string) => Promise<void>;
  createEntry: (input: EntryInput) => Promise<Entry>;
  updateEntry: (id: string, input: EntryInput) => Promise<Entry>;
  deleteEntry: (id: string) => Promise<void>;

  // Weather for the city chosen in Settings (logged-in users only). The server calls the
  // weather service; this site never sees its key.
  /** Goes up when the city changes, so the weather on screen refetches (other edits don't). */
  weatherVersion: number;
  getWeather: (signal?: AbortSignal) => Promise<Weather>;
  getWeatherLocation: (signal?: AbortSignal) => Promise<{ location: WeatherLocation | null }>;
  setWeatherCity: (city: string) => Promise<{ location: WeatherLocation | null }>;
  clearWeatherCity: () => Promise<void>;

  // Profile picture (logged-in users only). The image is fetched with the login token, so it's
  // turned into a Blob here rather than linked directly from an <img>.
  /** Goes up when the picture changes, so every avatar on screen refetches. */
  avatarVersion: number;
  getAvatar: (signal?: AbortSignal) => Promise<Blob>;
  uploadAvatar: (image: Blob) => Promise<void>;
  removeAvatar: () => Promise<void>;
};

const VaultContext = createContext<VaultContextValue | null>(null);

export function VaultProvider({ children }: { children: ReactNode }) {
  const { session, logout } = useSession();
  const router = useRouter();
  const token = session.mode === "user" ? session.token : null;
  const canEdit = session.mode === "user";
  const readBase = canEdit ? "/api" : "/api/public";

  const [topics, setTopics] = useState<Topic[]>([]);
  const [topicsStatus, setTopicsStatus] = useState<Status>("loading");
  const [topicsError, setTopicsError] = useState("");
  const [version, setVersion] = useState(0);
  const [reloadCount, setReloadCount] = useState(0);
  const [weatherVersion, setWeatherVersion] = useState(0);
  const [avatarVersion, setAvatarVersion] = useState(0);

  // A 401 means the token is no longer good: log out and explain on the login page.
  const handleError = useCallback(
    (err: unknown): never => {
      if (err instanceof ApiError && err.status === 401 && canEdit) {
        setNotice("Your session expired. Please log in again.");
        logout();
        router.replace("/login");
      }
      throw err;
    },
    [canEdit, logout, router]
  );

  const read = useCallback(
    <T,>(path: string, signal?: AbortSignal) =>
      apiFetch<T>(`${readBase}${path}`, { token, signal }).catch(handleError),
    [readBase, token, handleError]
  );

  const write = useCallback(
    async <T,>(path: string, method: "POST" | "PUT" | "DELETE", body?: unknown) => {
      const result = await apiFetch<T>(`/api${path}`, { method, body, token }).catch(handleError);
      setVersion((v) => v + 1);
      return result;
    },
    [token, handleError]
  );

  // Weather routes are private (/api, never /api/public) and only exist for logged-in users.
  const weatherCall = useCallback(
    async <T,>(path: string, { method = "GET", body, signal }: { method?: "GET" | "PUT" | "DELETE"; body?: unknown; signal?: AbortSignal } = {}) => {
      const result = await apiFetch<T>(`/api/weather${path}`, { method, body, token, signal }).catch(handleError);
      if (method !== "GET") setWeatherVersion((v) => v + 1);
      return result;
    },
    [token, handleError]
  );

  const getAvatar = useCallback(
    (signal?: AbortSignal) => apiFetch<Blob>("/api/profile/avatar", { token, signal, asBlob: true }).catch(handleError),
    [token, handleError]
  );
  const changeAvatar = useCallback(
    async (image: Blob | null) => {
      if (image) await apiFetch("/api/profile/avatar", { method: "PUT", file: image, token }).catch(handleError);
      else await apiFetch("/api/profile/avatar", { method: "DELETE", token }).catch(handleError);
      setAvatarVersion((v) => v + 1);
    },
    [token, handleError]
  );

  // Load the topic list for the Knowledge Panel, and again whenever something changes.
  useEffect(() => {
    const controller = new AbortController();
    apiFetch<Topic[]>(`${readBase}/topics`, { token, signal: controller.signal })
      .then((list) => {
        setTopics(list);
        setTopicsStatus("ready");
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        if (err instanceof ApiError && err.status === 401 && canEdit) return handleError(err);
        setTopicsError(err.message);
        setTopicsStatus("error");
      });
    return () => controller.abort();
  }, [readBase, token, canEdit, version, reloadCount, handleError]);

  const reloadTopics = useCallback(() => {
    setTopicsStatus("loading");
    setReloadCount((n) => n + 1);
  }, []);

  const value = useMemo<VaultContextValue>(
    () => ({
      canEdit,
      topics,
      topicsStatus,
      topicsError,
      reloadTopics,
      version,
      getEntries: (topicId, signal) =>
        read<EntryCard[]>(topicId ? `/entries?topic=${encodeURIComponent(topicId)}` : "/entries", signal),
      getEntry: (id, signal) => read<Entry>(`/entries/${encodeURIComponent(id)}`, signal),
      search: (q, signal) => read<SearchResult>(`/entries/search?q=${encodeURIComponent(q)}`, signal),
      createTopic: (name) => write<Topic>("/topics", "POST", { name }),
      updateTopic: (id, fields) => write<Topic>(`/topics/${id}`, "PUT", fields),
      deleteTopic: async (id) => {
        await write(`/topics/${id}`, "DELETE");
      },
      createEntry: (input) => write<Entry>("/entries", "POST", input),
      updateEntry: (id, input) => write<Entry>(`/entries/${id}`, "PUT", input),
      deleteEntry: async (id) => {
        await write(`/entries/${id}`, "DELETE");
      },
      weatherVersion,
      getWeather: (signal) => weatherCall<Weather>("", { signal }),
      getWeatherLocation: (signal) => weatherCall<{ location: WeatherLocation | null }>("/location", { signal }),
      setWeatherCity: (city) => weatherCall<{ location: WeatherLocation | null }>("/location", { method: "PUT", body: { city } }),
      clearWeatherCity: async () => {
        await weatherCall("/location", { method: "DELETE" });
      },
      avatarVersion,
      getAvatar,
      uploadAvatar: (image) => changeAvatar(image),
      removeAvatar: () => changeAvatar(null),
    }),
    [canEdit, topics, topicsStatus, topicsError, reloadTopics, version, read, write, weatherVersion, weatherCall, avatarVersion, getAvatar, changeAvatar]
  );

  return <VaultContext.Provider value={value}>{children}</VaultContext.Provider>;
}

export function useVault() {
  const ctx = useContext(VaultContext);
  if (!ctx) throw new Error("useVault must be used inside <VaultProvider>");
  return ctx;
}
