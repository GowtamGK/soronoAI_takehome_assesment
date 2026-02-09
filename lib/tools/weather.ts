import { tool } from "ai";
import { z } from "zod";

const OPEN_METEO_BASE_URL = "https://api.open-meteo.com/v1/forecast";

const DEFAULT_DAILY_VARIABLES = [
  "temperature_2m_max",
  "temperature_2m_min",
  "precipitation_sum",
  "windspeed_10m_max",
  "weathercode",
];

export const weatherTool = tool({
  description:
    "Get weather forecast data for a location. Use this when the user asks about weather, temperature, rain, wind, or forecasts for any location.",
  parameters: z.object({
    latitude: z
      .number()
      .min(-90)
      .max(90)
      .describe("Latitude of the location (-90 to 90)"),
    longitude: z
      .number()
      .min(-180)
      .max(180)
      .describe("Longitude of the location (-180 to 180)"),
    forecast_days: z
      .number()
      .int()
      .min(1)
      .max(7)
      .default(3)
      .describe("Number of forecast days (1-7, default 3)"),
    daily: z
      .array(z.string())
      .default(DEFAULT_DAILY_VARIABLES)
      .describe(
        "Daily weather variables to include. Options: temperature_2m_max, temperature_2m_min, precipitation_sum, windspeed_10m_max, weathercode"
      ),
  }),
  execute: async ({ latitude, longitude, forecast_days, daily }) => {
    try {
      const params = new URLSearchParams({
        latitude: latitude.toString(),
        longitude: longitude.toString(),
        forecast_days: forecast_days.toString(),
        daily: daily.join(","),
        timezone: "auto",
      });

      const url = `${OPEN_METEO_BASE_URL}?${params.toString()}`;
      const response = await fetch(url);

      if (!response.ok) {
        const errorText = await response.text().catch(() => "Unknown error");
        return {
          error: `Open-Meteo API returned status ${response.status}: ${errorText}`,
        };
      }

      const data = await response.json();

      if (!data.daily || !data.daily.time) {
        return {
          error: "Invalid response from Open-Meteo API: missing daily forecast data",
        };
      }

      // Build a structured, easy-to-read forecast result
      const forecast = data.daily.time.map((date: string, index: number) => {
        const entry: Record<string, string | number> = { date };

        if (data.daily.temperature_2m_max) {
          entry.temperature_max = data.daily.temperature_2m_max[index];
          entry.temperature_max_unit = data.daily_units?.temperature_2m_max ?? "°C";
        }
        if (data.daily.temperature_2m_min) {
          entry.temperature_min = data.daily.temperature_2m_min[index];
          entry.temperature_min_unit = data.daily_units?.temperature_2m_min ?? "°C";
        }
        if (data.daily.precipitation_sum) {
          entry.precipitation = data.daily.precipitation_sum[index];
          entry.precipitation_unit = data.daily_units?.precipitation_sum ?? "mm";
        }
        if (data.daily.windspeed_10m_max) {
          entry.wind_speed_max = data.daily.windspeed_10m_max[index];
          entry.wind_speed_unit = data.daily_units?.windspeed_10m_max ?? "km/h";
        }
        if (data.daily.weathercode) {
          entry.weather_code = data.daily.weathercode[index];
        }

        return entry;
      });

      return {
        location: {
          latitude: data.latitude,
          longitude: data.longitude,
          timezone: data.timezone,
          elevation: data.elevation,
        },
        forecast,
      };
    } catch (error) {
      if (error instanceof TypeError && error.message.includes("fetch")) {
        return { error: "Network error: unable to reach the Open-Meteo API" };
      }
      return {
        error: `Unexpected error fetching weather data: ${error instanceof Error ? error.message : String(error)}`,
      };
    }
  },
});
