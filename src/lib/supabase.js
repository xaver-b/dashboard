import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_KEY } from '../config.js';
import { ls } from './util.js';

// Werte aus config.js, sonst aus dem Einrichtungs-Bildschirm (pro Gerät gespeichert)
export function getConfig() {
  const local = ls.get('dash:config', {}) || {};
  return { url: (SUPABASE_URL || local.url || '').trim().replace(/\/$/, ''), key: (SUPABASE_KEY || local.key || '').trim() };
}
export const isConfigured = () => { const c = getConfig(); return !!(c.url && c.key); };

let client = null;
export function sb() {
  if (!client) {
    const c = getConfig();
    client = createClient(c.url, c.key, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'dash:auth' } });
  }
  return client;
}

/** Ruft eine Edge Function mit dem Login des Nutzers auf. */
export async function callFunction(name, body) {
  const { data, error } = await sb().functions.invoke(name, { body });
  if (error) {
    let msg = error.message;
    try { const j = await error.context.json(); if (j && j.error) msg = j.error; } catch {}
    throw new Error(msg);
  }
  return data;
}
