const WEATHER_CODES: Record<number, { label: string; emoji: string }> = {
  0: { label: "Despejado", emoji: "☀️" },
  1: { label: "Mayormente despejado", emoji: "🌤️" },
  2: { label: "Parcialmente nublado", emoji: "⛅" },
  3: { label: "Nublado", emoji: "☁️" },
  45: { label: "Niebla", emoji: "🌫️" },
  48: { label: "Niebla con escarcha", emoji: "🌫️" },
  51: { label: "Llovizna ligera", emoji: "🌦️" },
  53: { label: "Llovizna", emoji: "🌦️" },
  55: { label: "Llovizna intensa", emoji: "🌧️" },
  56: { label: "Llovizna helada", emoji: "🌧️" },
  57: { label: "Llovizna helada intensa", emoji: "🌧️" },
  61: { label: "Lluvia ligera", emoji: "🌦️" },
  63: { label: "Lluvia", emoji: "🌧️" },
  65: { label: "Lluvia intensa", emoji: "🌧️" },
  66: { label: "Lluvia helada", emoji: "🌧️" },
  67: { label: "Lluvia helada intensa", emoji: "🌧️" },
  71: { label: "Nevada ligera", emoji: "🌨️" },
  73: { label: "Nevada", emoji: "🌨️" },
  75: { label: "Nevada intensa", emoji: "❄️" },
  77: { label: "Granos de nieve", emoji: "🌨️" },
  80: { label: "Chubascos ligeros", emoji: "🌦️" },
  81: { label: "Chubascos", emoji: "🌧️" },
  82: { label: "Chubascos fuertes", emoji: "⛈️" },
  85: { label: "Chubascos de nieve", emoji: "🌨️" },
  86: { label: "Chubascos de nieve fuertes", emoji: "❄️" },
  95: { label: "Tormenta eléctrica", emoji: "⛈️" },
  96: { label: "Tormenta con granizo", emoji: "⛈️" },
  99: { label: "Tormenta con granizo fuerte", emoji: "⛈️" },
};

export function weatherInfo(code: number): { label: string; emoji: string } {
  return WEATHER_CODES[code] ?? { label: "Sin datos", emoji: "🌡️" };
}

export interface WeatherReport {
  place: string;
  temperature: number;
  apparent: number;
  humidity: number;
  wind: number;
  max: number;
  min: number;
  code: number;
}

interface GeocodingResponse {
  results?: {
    name: string;
    country?: string;
    admin1?: string;
    latitude: number;
    longitude: number;
  }[];
}

interface ForecastResponse {
  current?: {
    temperature_2m?: number;
    apparent_temperature?: number;
    relative_humidity_2m?: number;
    weather_code?: number;
    wind_speed_10m?: number;
  };
  daily?: {
    temperature_2m_max?: number[];
    temperature_2m_min?: number[];
  };
}

export async function fetchWeather(city: string): Promise<WeatherReport | null> {
  const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=es&format=json`;
  const geoResponse = await fetch(geoUrl, { signal: AbortSignal.timeout(12_000) });
  if (!geoResponse.ok) throw new Error(`geocoding ${geoResponse.status}`);
  const geo = (await geoResponse.json()) as GeocodingResponse;
  const place = geo.results?.[0];
  if (!place) return null;

  const forecastUrl =
    `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}` +
    "&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m" +
    "&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1";
  const response = await fetch(forecastUrl, { signal: AbortSignal.timeout(12_000) });
  if (!response.ok) throw new Error(`forecast ${response.status}`);
  const data = (await response.json()) as ForecastResponse;
  const current = data.current;
  if (!current) throw new Error("respuesta sin datos actuales");

  const label = [place.name, place.admin1, place.country].filter((part, index, all) => part && all.indexOf(part) === index);
  return {
    place: label.slice(0, 2).join(", "),
    temperature: current.temperature_2m ?? 0,
    apparent: current.apparent_temperature ?? current.temperature_2m ?? 0,
    humidity: current.relative_humidity_2m ?? 0,
    wind: current.wind_speed_10m ?? 0,
    code: current.weather_code ?? 0,
    max: data.daily?.temperature_2m_max?.[0] ?? current.temperature_2m ?? 0,
    min: data.daily?.temperature_2m_min?.[0] ?? current.temperature_2m ?? 0,
  };
}
