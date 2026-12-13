"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ApiError } from "@/lib/api";
import { useLoad } from "@/lib/hooks";
import { useVault } from "@/lib/vault";
import type { Weather, WeatherLocation } from "@/lib/types";
import styles from "./Weather.module.css";

const ICONS: Record<string, string> = {
  Clear: "☀️",
  Clouds: "☁️",
  Rain: "🌧️",
  Drizzle: "🌦️",
  Thunderstorm: "⛈️",
  Snow: "❄️",
  Mist: "🌫️",
  Fog: "🌫️",
  Haze: "🌫️",
  Smoke: "🌫️",
  Dust: "🌪️",
  Sand: "🌪️",
  Tornado: "🌪️",
};

function weatherIcon(w: Weather) {
  if (w.condition === "Clear" && !w.isDay) return "🌙";
  return ICONS[w.condition] ?? "🌡️";
}

function placeName(loc: WeatherLocation) {
  return [loc.name, loc.region, loc.country].filter(Boolean).join(", ");
}

/** Loads the weather for the saved city. null = no city chosen yet (the API answers 404). */
function useWeather() {
  const { canEdit, weatherVersion, getWeather } = useVault();
  return useLoad<Weather | null>(canEdit ? `weather:${weatherVersion}` : null, (signal) =>
    getWeather(signal).catch((err) => {
      if (err instanceof ApiError && err.status === 404) return null;
      throw err;
    })
  );
}

/** A one-line forecast above your name in the sidebar. Shows nothing until a city is chosen. */
export function WeatherBadge() {
  const weather = useWeather();
  if (weather.status !== "ready" || !weather.data) return null;
  const w = weather.data;
  return (
    <Link href="/settings" className={styles.badge} title={`${placeName(w.location)}: ${w.description}`}>
      <span aria-hidden="true">{weatherIcon(w)}</span>
      <span className={styles.badgeTemp}>{w.tempF}°F</span>
      <span className={styles.badgePlace}>{w.location.name}</span>
    </Link>
  );
}

/** The Weather section of Settings: today's weather, and the form to choose your city. */
export function WeatherSettings() {
  const { canEdit, setWeatherCity, clearWeatherCity } = useVault();
  const weather = useWeather();
  const [city, setCity] = useState("");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");

  if (!canEdit) {
    return (
      <p className={styles.muted}>
        <Link href="/login">Log in</Link> to see the weather for your city here and in the sidebar.
      </p>
    );
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    setFormError("");
    if (!city.trim()) return setFormError('Type a city, like "Austin, TX, US"');
    setBusy(true);
    try {
      await setWeatherCity(city);
      setCity("");
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not save the city");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    setFormError("");
    try {
      await clearWeatherCity();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not remove the city");
    } finally {
      setBusy(false);
    }
  }

  const w = weather.status === "ready" ? weather.data : null;

  return (
    <>
      {weather.status === "loading" && <p className={styles.muted}>Loading the weather…</p>}
      {weather.status === "error" && (
        <p className={styles.error} role="alert">
          {weather.error}{" "}
          <button type="button" className="btn btn-small" onClick={weather.retry}>
            Try again
          </button>
        </p>
      )}
      {weather.status === "ready" && !w && (
        <p className={styles.muted}>Choose a city to see its weather here and in the sidebar.</p>
      )}
      {w && (
        <div className={styles.now}>
          <span className={styles.bigIcon} aria-hidden="true">
            {weatherIcon(w)}
          </span>
          <div>
            <p className={styles.place}>{placeName(w.location)}</p>
            <p className={styles.temp}>
              {w.tempF}°F <span className={styles.tempC}>/ {w.tempC}°C</span>
            </p>
            <p className={styles.muted}>
              <span className={styles.capitalize}>{w.description}</span> · feels like {w.feelsLikeF}°F
              {w.humidity !== null && <> · {w.humidity}% humidity</>}
              {w.windMph !== null && <> · wind {w.windMph} mph</>}
            </p>
          </div>
        </div>
      )}

      <form className={styles.form} onSubmit={save} noValidate>
        <label htmlFor="weather-city">{w ? "Change city" : "Your city"}</label>
        <div className={styles.row}>
          <input
            id="weather-city"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="e.g. Austin, TX, US"
            maxLength={100}
            autoComplete="address-level2"
          />
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? "Saving…" : "Save"}
          </button>
          {w && (
            <button type="button" className="btn" onClick={remove} disabled={busy}>
              Remove
            </button>
          )}
        </div>
        <p className={styles.hint}>Add the state or country if there&apos;s more than one place with that name.</p>
        {formError && (
          <p className={styles.error} role="alert">
            {formError}
          </p>
        )}
      </form>
      <p className={styles.credit}>Weather data from OpenWeather.</p>
    </>
  );
}
