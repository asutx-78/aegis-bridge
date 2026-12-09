// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearLiveContextCache,
  fetchLiveWeatherContext,
} from "@/lib/live-context";

describe("fetchLiveWeatherContext", () => {
  beforeEach(() => {
    clearLiveContextCache();
  });
  it("returns NORMAL hazard level for clear, calm conditions", async () => {
    const mockFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            results: [
              {
                name: "Seattle",
                admin1: "Washington",
                country: "United States",
                latitude: 47.6062,
                longitude: -122.3321,
              },
            ],
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            current: {
              temperature_2m: 18.4,
              precipitation: 0,
              weather_code: 0,
              wind_speed_10m: 9.5,
            },
          }),
          { status: 200 }
        )
      );

    const result = await fetchLiveWeatherContext("Seattle", mockFetch);
    expect(result).not.toBeNull();
    expect(result?.locationName).toBe("Seattle, Washington, United States");
    expect(result?.temperatureC).toBe(18.4);
    expect(result?.windKph).toBe(9.5);
    expect(result?.weatherSummary).toBe("Clear sky");
    expect(result?.hazardLevel).toBe("NORMAL");
  });

  it("returns SEVERE hazard level for thunderstorm or high-wind conditions", async () => {
    const mockFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            results: [
              {
                name: "Bhubaneswar",
                admin1: "Odisha",
                country: "India",
                latitude: 20.2961,
                longitude: 85.8245,
              },
            ],
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            current: {
              temperature_2m: 29.1,
              precipitation: 22.0,
              weather_code: 95,
              wind_speed_10m: 68.0,
            },
          }),
          { status: 200 }
        )
      );

    const result = await fetchLiveWeatherContext("Bhubaneswar", mockFetch);
    expect(result).not.toBeNull();
    expect(result?.weatherSummary).toBe("Thunderstorm");
    expect(result?.hazardLevel).toBe("SEVERE");
  });

  it("returns null gracefully on empty query, unknown location, HTTP error, or timeout", async () => {
    const unusedFetch = vi.fn<typeof fetch>();
    expect(await fetchLiveWeatherContext("   ", unusedFetch)).toBeNull();
    expect(unusedFetch).not.toHaveBeenCalled();

    const unknownLocFetch = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(JSON.stringify({ results: [] }), { status: 200 })
    );
    expect(
      await fetchLiveWeatherContext("NowherevilleXYZ", unknownLocFetch)
    ).toBeNull();

    const errorFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("Server Error", { status: 500 }));
    expect(await fetchLiveWeatherContext("Seattle", errorFetch)).toBeNull();

    const timeoutFetch = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new DOMException("Timed out", "TimeoutError"));
    expect(await fetchLiveWeatherContext("Seattle", timeoutFetch)).toBeNull();
  });

  it("caches weather telemetry within TTL and avoids duplicate fetch calls", async () => {
    const mockFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            results: [
              {
                name: "Boston",
                admin1: "Massachusetts",
                country: "United States",
                latitude: 42.3601,
                longitude: -71.0589,
              },
            ],
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            current: {
              temperature_2m: 11.2,
              precipitation: 0,
              weather_code: 1,
              wind_speed_10m: 14,
            },
          }),
          { status: 200 }
        )
      );

    const first = await fetchLiveWeatherContext("Boston", mockFetch);
    const second = await fetchLiveWeatherContext("  boston ", mockFetch);

    expect(first).not.toBeNull();
    expect(second).toEqual(first);
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });
});
