// Schüler-Portal (art soft and more, „Infoportal“) – Anmeldung und Vertretungsplan lesen.
// Das Portal ist eine Laravel-Sanctum-App: erst CSRF-Cookie holen, dann mit E-Mail + Passwort anmelden (Cookie-Sitzung), dann die API lesen.
// Nichts davon steht im Frontend: E-Mail und Passwort liegen nur als Secrets auf dem Server.

export const PORTAL = {
  api: 'https://api.schueler.schule-infoportal.de/dingogym',
  origin: 'https://schueler.schule-infoportal.de'
};

export type Eintrag = {
  date: string; hour: number | null; hourEnd: number | null;
  uf: string; cls: string; abs: string; vertr: string; vuf: string; room: string; text: string; reason: string;
};
export type Ergebnis = { items: Eintrag[]; mitteilungen: string[] };

type FetchFn = typeof fetch;

class Jar {
  private c = new Map<string, string>();
  add(res: Response) {
    const list = (res.headers as Headers & { getSetCookie?: () => string[] }).getSetCookie?.() ?? [];
    for (const s of list) {
      const kv = s.split(';')[0]; const i = kv.indexOf('=');
      if (i > 0) { const k = kv.slice(0, i).trim(), v = kv.slice(i + 1).trim(); if (v === '' || /expires=Thu, 01 Jan 1970/i.test(s)) this.c.delete(k); else this.c.set(k, v); }
    }
  }
  header() { return [...this.c].map(([k, v]) => `${k}=${v}`).join('; '); }
  xsrf() { const v = this.c.get('XSRF-TOKEN'); try { return v ? decodeURIComponent(v) : ''; } catch { return v || ''; } }
}

const str = (v: unknown) => (v == null ? '' : String(v).trim());
const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) && v !== null && v !== '' ? n : null; };
const ymd = (v: unknown) => str(v).slice(0, 10);

export function parseVertretungen(body: any): Ergebnis {
  const rows = Array.isArray(body?.data) ? body.data : [];
  const items: Eintrag[] = rows.slice(0, 1500).map((r: any) => ({
    date: ymd(r.date), hour: num(r.hour), hourEnd: num(r.hourEnd),
    uf: str(r.uf), cls: str(r.class), abs: str(r.abs_teacher), vertr: str(r.vertr_teacher), vuf: str(r.vertr_uf),
    room: str(r.room), text: str(r.text), reason: str(r.reason)
  })).filter((e: Eintrag) => /^\d{4}-\d{2}-\d{2}$/.test(e.date));
  const mit = Array.isArray(body?.mitteilungen) ? body.mitteilungen : [];
  const mitteilungen = mit.slice(0, 20).map((m: any) => typeof m === 'string' ? m : str(m?.text ?? m?.title ?? m?.message ?? JSON.stringify(m))).filter(Boolean).map((s: string) => s.slice(0, 500));
  return { items, mitteilungen };
}

export async function holeVertretungen(email: string, password: string, f: FetchFn = fetch): Promise<Ergebnis> {
  const jar = new Jar();
  const call = async (path: string, init: RequestInit = {}) => {
    const headers: Record<string, string> = {
      Accept: 'application/json', Origin: PORTAL.origin, Referer: PORTAL.origin + '/', 'X-Requested-With': 'XMLHttpRequest',
      ...(jar.header() ? { Cookie: jar.header() } : {}), ...(jar.xsrf() ? { 'X-XSRF-TOKEN': jar.xsrf() } : {}),
      ...((init.headers as Record<string, string>) || {})
    };
    const res = await f(PORTAL.api + path, { ...init, headers, redirect: 'manual' });
    jar.add(res);
    return res;
  };
  const login = () => call('/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });

  const c1 = await call('/sanctum/csrf-cookie');
  if (c1.status >= 400) throw new Error(`Portal nicht erreichbar (${c1.status})`);
  let res = await login();
  if (res.status === 419) { await call('/sanctum/csrf-cookie'); res = await login(); }
  if (res.status === 422 || res.status === 401) throw new Error('Portal-Anmeldung abgelehnt: E-Mail oder Passwort stimmt nicht');
  if (res.status === 429) throw new Error('Portal: zu viele Anmeldeversuche, bitte später erneut');
  if (res.status >= 400) throw new Error(`Portal-Anmeldung fehlgeschlagen (${res.status})`);

  const vp = await call('/api/vertretungsplan');
  if (vp.status === 401 || vp.status === 419) throw new Error('Portal: Sitzung nicht gültig');
  if (vp.status >= 400) throw new Error(`Vertretungsplan nicht lesbar (${vp.status})`);
  let body: unknown;
  try { body = await vp.json(); } catch { throw new Error('Portal lieferte keine lesbaren Daten'); }
  return parseVertretungen(body);
}
