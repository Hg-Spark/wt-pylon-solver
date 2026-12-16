import {parseRecentAircraft, updatedRecentAircraft} from "../domain/aircraft";

const RECENT_KEY = "wt_recent_aircraft";

function clearRecentAircraftCookie(): void {
  document.cookie = `${RECENT_KEY}=; Path=/; Max-Age=0; SameSite=Lax`;
}

export function readRecentAircraft(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const stored = window.localStorage.getItem(RECENT_KEY);
    if (stored !== null) {
      clearRecentAircraftCookie();
      return parseRecentAircraft(JSON.parse(stored));
    }

    const match = document.cookie.split(";").map((part) => part.trim())
      .find((part) => part.startsWith(`${RECENT_KEY}=`));
    if (!match) return [];

    const recent = parseRecentAircraft(JSON.parse(decodeURIComponent(match.slice(RECENT_KEY.length + 1))));
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(recent));
    clearRecentAircraftCookie();
    return recent;
  } catch {
    return [];
  }
}

export function saveRecentAircraft(id: string, existing: readonly string[]): string[] {
  const next = updatedRecentAircraft(existing, id);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      clearRecentAircraftCookie();
    } catch {
      // Keep the in-memory recent list if browser storage is unavailable.
    }
  }
  return next;
}
