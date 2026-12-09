import {
  PAYLOAD_LIMITS,
  PIPELINE_TIMEOUTS,
  WEATHER_CACHE_CONFIG,
} from "./constants";
import type { HazardLevel, LiveContext } from "./schemas";

interface CachedLiveContextEntry {
  value: LiveContext;
  expiresAt: number;
}

const liveContextCache = new Map<string, CachedLiveContextEntry>();

/** Clears the in-memory Open-Meteo weather cache (for deterministic unit tests). */
export function clearLiveContextCache(): void {
  liveContextCache.clear();
}

interface OpenMeteoGeocodingResponse {
  results?: Array<{
    name?: string;
    admin1?: string;
    country?: string;
    latitude?: number;
    longitude?: number;
  }>;
}

interface OpenMeteoForecastResponse {
  current?: {
    temperature_2m?: number;
    precipitation?: number;
    weather_code?: number;
    wind_speed_10m?: number;
  };
}

const WMO_WEATHER_DESCRIPTIONS: Record<number, string> = {
  0: "Clear sky",
  1: "Mainly clear",
  2: "Partly cloudy",
  3: "Overcast",
  45: "Fog",
  48: "Depositing rime fog",
  51: "Light drizzle",
  53: "Moderate drizzle",
  55: "Dense drizzle",
  56: "Light freezing drizzle",
  57: "Dense freezing drizzle",
  61: "Slight rain",
  63: "Moderate rain",
  65: "Heavy rain",
  66: "Light freezing rain",
  67: "Heavy freezing rain",
  71: "Slight snowfall",
  73: "Moderate snowfall",
  75: "Heavy snowfall",
  77: "Snow grains",
  80: "Slight rain showers",
  81: "Moderate rain showers",
  82: "Violent rain showers",
  85: "Slight snow showers",
  86: "Heavy snow showers",
  95: "Thunderstorm",
  96: "Thunderstorm with slight hail",
  99: "Thunderstorm with heavy hail",
};

/** Maps a WMO weather code into a concise human-readable condition label. */
export function describeWmoCode(code: number | undefined): string {
  if (typeof code !== "number" || !Number.isFinite(code)) {
    return "Unknown conditions";
  }
  return WMO_WEATHER_DESCRIPTIONS[code] ?? `Weather code ${code}`;
}

/** Computes a weather hazard level from wind speed, precipitation, and WMO code. */
export function computeHazardLevel(params: {
  windKph: number;
  precipitationMm: number;
  weatherCode: number;
}): HazardLevel {
  const { windKph, precipitationMm, weatherCode } = params;

  const severeCodes = new Set([65, 67, 75, 82, 86, 95, 96, 99]);
  const advisoryCodes = new Set([45, 48, 55, 56, 57, 63, 66, 73, 81, 85]);

  if (severeCodes.has(weatherCode) || windKph >= 60 || precipitationMm >= 15) {
    return "SEVERE";
  }

  if (advisoryCodes.has(weatherCode) || windKph >= 35 || precipitationMm >= 4) {
    return "ADVISORY";
  }

  return "NORMAL";
}

/**
 * Fetches live weather and hazard telemetry from Open-Meteo (no API key required).
 * Returns null gracefully on unknown locations, network errors, or timeouts.
 */
export async function fetchLiveWeatherContext(
  locationQuery: string,
  fetchFn: typeof fetch = fetch
): Promise<LiveContext | null> {
  const trimmed = locationQuery.trim();
  if (!trimmed || trimmed.length > PAYLOAD_LIMITS.MAX_LOCATION_QUERY_CHARS) {
    return null;
  }

  const cacheKey = trimmed.toLowerCase();
  const now = Date.now();
  const cached = liveContextCache.get(cacheKey);
  if (cached) {
    if (cached.expiresAt > now) {
      return cached.value;
    }
    liveContextCache.delete(cacheKey);
  }

  const deadlineSignal = AbortSignal.timeout(PIPELINE_TIMEOUTS.WEATHER_MS);

  try {
    const geoUrl = new URL("https://geocoding-api.open-meteo.com/v1/search");
    geoUrl.searchParams.set("name", trimmed);
    geoUrl.searchParams.set("count", "1");
    geoUrl.searchParams.set("language", "en");
    geoUrl.searchParams.set("format", "json");

    const geoRes = await fetchFn(geoUrl.toString(), {
      method: "GET",
      signal: deadlineSignal,
      headers: { Accept: "application/json" },
    });

    if (!geoRes.ok) {
      return null;
    }

    const geoData = (await geoRes.json()) as OpenMeteoGeocodingResponse;
    const match = geoData.results?.[0];
    if (
      !match ||
      typeof match.latitude !== "number" ||
      typeof match.longitude !== "number"
    ) {
      return null;
    }

    const locationParts = [match.name, match.admin1, match.country].filter(
      (part): part is string => Boolean(part && part.trim().length > 0)
    );
    const locationName = locationParts.join(", ") || trimmed;

    const forecastUrl = new URL("https://api.open-meteo.com/v1/forecast");
    forecastUrl.searchParams.set("latitude", String(match.latitude));
    forecastUrl.searchParams.set("longitude", String(match.longitude));
    forecastUrl.searchParams.set(
      "current",
      "temperature_2m,precipitation,weather_code,wind_speed_10m"
    );
    forecastUrl.searchParams.set("timezone", "auto");

    const forecastRes = await fetchFn(forecastUrl.toString(), {
      method: "GET",
      signal: deadlineSignal,
      headers: { Accept: "application/json" },
    });

    if (!forecastRes.ok) {
      return null;
    }

    const forecastData =
      (await forecastRes.json()) as OpenMeteoForecastResponse;
    const current = forecastData.current;
    if (!current || typeof current.temperature_2m !== "number") {
      return null;
    }

    const temperatureC = current.temperature_2m;
    const windKph =
      typeof current.wind_speed_10m === "number" && current.wind_speed_10m >= 0
        ? current.wind_speed_10m
        : 0;
    const precipitationMm =
      typeof current.precipitation === "number" && current.precipitation >= 0
        ? current.precipitation
        : 0;
    const weatherCode =
      typeof current.weather_code === "number" ? current.weather_code : -1;

    const result: LiveContext = {
      locationName,
      temperatureC,
      windKph,
      weatherSummary: describeWmoCode(weatherCode),
      hazardLevel: computeHazardLevel({
        windKph,
        precipitationMm,
        weatherCode,
      }),
      fetchedAt: new Date().toISOString(),
    };

    if (liveContextCache.size >= WEATHER_CACHE_CONFIG.MAX_ENTRIES) {
      const oldestKey = liveContextCache.keys().next().value;
      if (oldestKey !== undefined) {
        liveContextCache.delete(oldestKey);
      }
    }
    liveContextCache.set(cacheKey, {
      value: result,
      expiresAt: Date.now() + WEATHER_CACHE_CONFIG.TTL_MS,
    });

    return result;
  } catch {
    return null;
  }
}
