/** Ist es gerade hell? Sonnenauf- und -untergang für Bayern, auf ein paar Minuten genau, ohne Internet berechnet */
export function isDaylight(d = new Date()) {
  const n = Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 864e5), rad = Math.PI / 180;
  const decl = -23.44 * rad * Math.cos(2 * Math.PI * (n + 10) / 365), half = Math.acos(-Math.tan(48.5 * rad) * Math.tan(decl)) / rad / 15;
  const h = d.getUTCHours() + d.getUTCMinutes() / 60, noon = 11.25; // Mittag bei etwa 11,5 Grad Ost in Weltzeit
  return h >= noon - half && h < noon + half;
}
