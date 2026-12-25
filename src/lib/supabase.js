import { SUPABASE_URL, SUPABASE_KEY } from '../config.js';
import { ls } from './util.js';

// Werte aus config.js, sonst aus dem Einrichtungs-Bildschirm (pro Gerät gespeichert)
export function getConfig() {
  const local = ls.get('dash:config', {}) || {};
  return { url: (SUPABASE_URL || local.url || '').trim().replace(/\/$/, ''), key: (SUPABASE_KEY || local.key || '').trim() };
}
export const isConfigured = () => { const c = getConfig(); return !!(c.url && c.key); };

let client = null;
/** Supabase-Client (Promise). Die Bibliothek wird erst nach dem ersten Zeichnen geladen, damit die App schneller startet. */
export function sb() {
  client ||= import('@supabase/supabase-js').then(({ createClient }) => {
    const c = getConfig();
    return createClient(c.url, c.key, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'dash:auth' } });
  }).catch(e => { client = null; throw e; });
  return client;
}
/** Gespeicherter Login auf diesem Gerät: Nutzer-ID, '' (unbekannt) oder null (nicht angemeldet) */
export function savedUser() {
  const s = ls.get('dash:auth', null);
  return s ? s.user?.id || '' : null;
}

/** Ruft eine Edge Function mit dem Login des Nutzers auf. */
export async function callFunction(name, body) {
  const { data, error } = await (await sb()).functions.invoke(name, { body });
  if (error) {
    let msg = error.name === 'FunctionsFetchError' ? 'Keine Verbindung zum Server. Prüfe dein Internet und versuch es noch einmal.' : error.message;
    try { const j = await error.context.json(); if (j && j.error) msg = j.error; } catch {}
    throw new Error(msg);
  }
  return data;
}
