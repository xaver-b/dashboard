// Der Browser meldet „installierbar“ kurz nach dem Start; die Einstellungen (später geladen) holen sich das Ereignis hier ab.
export const install = { event: null };
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); install.event = e; });
