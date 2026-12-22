// Wetter von Open-Meteo (kostenlos, ohne API-Schlüssel)
import { ls } from './util.js';
import { getDoc, putDoc } from './store.js';

const WMO = {
  0: ['☀️', 'Klar'], 1: ['🌤️', 'Überwiegend klar'], 2: ['⛅', 'Teils bewölkt'], 3: ['☁️', 'Bewölkt'], 45: ['🌫️', 'Nebel'], 48: ['🌫️', 'Raureifnebel'],
  51: ['🌦️', 'Leichter Niesel'], 53: ['🌦️', 'Niesel'], 55: ['🌧️', 'Starker Niesel'], 56: ['🌧️', 'Gefrierender Niesel'], 57: ['🌧️', 'Gefrierender Niesel'],
  61: ['🌦️', 'Leichter Regen'], 63: ['🌧️', 'Regen'], 65: ['🌧️', 'Starker Regen'], 66: ['🌧️', 'Gefrierender Regen'], 67: ['🌧️', 'Gefrierender Regen'],
  71: ['🌨️', 'Leichter Schnee'], 73: ['🌨️', 'Schnee'], 75: ['❄️', 'Starker Schnee'], 77: ['🌨️', 'Schneegriesel'],
  80: ['🌦️', 'Regenschauer'], 81: ['🌧️', 'Regenschauer'], 82: ['⛈️', 'Heftige Schauer'], 85: ['🌨️', 'Schneeschauer'], 86: ['🌨️', 'Schneeschauer'],
  95: ['⛈️', 'Gewitter'], 96: ['⛈️', 'Gewitter mit Hagel'], 99: ['⛈️', 'Gewitter mit Hagel']
};
export const wmo = (c, night) => { const w = WMO[c] || ['🌡️', '–']; return c <= 1 && night ? ['🌙', w[1]] : w; };

export const getPlace = () => (getDoc('settings') || {}).place || null;
export function setPlace(place) { putDoc('settings', { ...(getDoc('settings') || {}), place }); ls.del('dash:weather'); }

export async function searchPlace(q) {
  const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=de&format=json`);
  const j = await r.json();
  return (j.results || []).map(x => ({ name: x.name, region: [x.admin1, x.country].filter(Boolean).join(', '), lat: x.latitude, lon: x.longitude }));
}
export function locate() {
  return new Promise((res, rej) => {
    if (!navigator.geolocation) return rej(new Error('Standort wird nicht unterstützt'));
    navigator.geolocation.getCurrentPosition(async p => {
      const lat = +p.coords.latitude.toFixed(3), lon = +p.coords.longitude.toFixed(3);
      res({ name: 'Mein Standort', region: '', lat, lon });
    }, e => rej(new Error(e.code === 1 ? 'Standort nicht erlaubt' : 'Standort nicht gefunden')), { timeout: 10000, maximumAge: 3600e3 });
  });
}

/** Gespeichertes Wetter sofort (bis 3 Stunden alt), damit beim Start nicht erst „lädt“ steht */
export function peekWeather(place) {
  const c = place && ls.get('dash:weather');
  return c && c.key === `${place.lat},${place.lon}` && Date.now() - c.at < 3 * 3600e3 ? c.data : null;
}
/** Wetter laden (15 Minuten Zwischenspeicher, offline der letzte Stand) */
export async function loadWeather(place) {
  const c = ls.get('dash:weather');
  if (c && c.key === `${place.lat},${place.lon}` && (Date.now() - c.at < 15 * 60e3 || !navigator.onLine)) return c.data;
  const u = `https://api.open-meteo.com/v1/forecast?latitude=${place.lat}&longitude=${place.lon}&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,is_day,precipitation&hourly=temperature_2m,weather_code,precipitation_probability,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset&timezone=auto&forecast_days=5`;
  try {
    const r = await fetch(u); if (!r.ok) throw new Error('Wetterdienst nicht erreichbar');
    const data = await r.json();
    ls.set('dash:weather', { key: `${place.lat},${place.lon}`, at: Date.now(), data });
    return data;
  } catch (e) { if (c && c.key === `${place.lat},${place.lon}`) return c.data; throw e; }
}
