// Übungsliste für den Fitness-Plan. Reihenfolge = Vorliebe (mit Gewicht zuerst, Körpergewicht als Rückfall).
// p = Bewegungsart, fam = Übungsfamilie (Variante A/B nimmt verschiedene), eq = benötigtes Equipment (alles davon; kh2/kb2 = zwei Stück),
// load = Gewichtsart, f = Startgewicht als Anteil vom Körpergewicht, st = belastete Stellen (bei Verletzung ausgeschlossen),
// lv = Mindest-Erfahrung, u = Einheit (wdh/sec/min), r = Bereich, uni = je Seite, h = Kurzanleitung, out = nur draußen.
// steps = Varianten von leicht nach schwer, start = Einstieg je Erfahrung.
export const EX = [
  // Knie-betont
  { id: 'lh_squat', n: 'Kniebeuge mit Langhantel', p: 'knie', fam: 'beuge', eq: ['lh', 'rack'], load: 'lh', f: 0.35, lv: 1, st: ['knie', 'ruecken', 'huefte', 'schulter'], h: 'Stange auf dem oberen Rücken, Rücken gerade, langsam runter.' },
  { id: 'kh_goblet', n: 'Kniebeuge mit Kurzhantel vor der Brust', p: 'knie', fam: 'beuge', eq: ['kh'], load: 'kh', f: 0.2, st: ['knie', 'huefte'], h: 'Eine Hantel mit beiden Händen halten, Brust aufrecht.' },
  { id: 'kb_squat', p: 'knie', fam: 'beuge', eq: ['kb'], load: 'kb', f: 0.22, st: ['knie', 'huefte'], steps: [
    { n: 'Kniebeuge mit Kettlebell vor der Brust', h: 'Kettlebell mit beiden Händen halten, Brust aufrecht.' }, { n: 'Kniebeuge mit zwei Kettlebells', eq: ['kb2'], h: 'Beide Kettlebells auf Schulterhöhe, Bauch fest.' },
    { n: 'Kniebeuge mit einem Fuß auf dem Stuhl und Kettlebell', lv: 1, r: [8, 14], uni: true, h: 'Hinterer Fuß auf einem stabilen Stuhl, vorne beugen.' }] },
  { id: 'sch_squat', n: 'Kniebeuge mit Hantelscheibe', p: 'knie', fam: 'beuge', eq: ['sch'], load: 'sch', f: 0.18, st: ['knie', 'huefte'], h: 'Scheibe mit beiden Händen fest vor der Brust halten.' },
  { id: 'bd_squat', n: 'Kniebeuge mit Band', p: 'knie', fam: 'beuge', eq: ['band'], load: 'band', st: ['knie', 'huefte'], h: 'Auf dem Band stehen, Enden auf Schulterhöhe halten.' },
  { id: 'bw_squat', p: 'knie', fam: 'beuge', st: ['knie', 'huefte'], start: [0, 1, 2], steps: [
    { n: 'Kniebeuge zum Stuhl', h: 'Langsam hinsetzen, kurz berühren, wieder aufstehen.' }, { n: 'Kniebeuge', h: 'Fersen bleiben am Boden, Rücken gerade.' },
    { n: 'Langsame Kniebeuge', h: '3 Sekunden runter, 1 Sekunde halten, hoch.' }, { n: 'Kniebeuge mit einem Fuß auf dem Stuhl', lv: 1, r: [8, 14], uni: true, h: 'Hinterer Fuß auf einem stabilen Stuhl, vorne beugen.' }] },
  { id: 'kh_lunge', n: 'Ausfallschritt rückwärts mit Kurzhanteln', p: 'knie', fam: 'ausfall', eq: ['kh', 'kh2'], load: 'kh', f: 0.08, uni: true, r: [8, 14], st: ['knie', 'huefte', 'knoechel'], h: 'Großer Schritt nach hinten, vorderes Knie über dem Fuß.' },
  { id: 'kb_lunge', p: 'knie', fam: 'ausfall', eq: ['kb'], load: 'kb', f: 0.13, uni: true, st: ['knie', 'huefte', 'knoechel'], steps: [
    { n: 'Ausfallschritt rückwärts mit Kettlebell', r: [8, 14], h: 'Kettlebell vor der Brust, großer Schritt nach hinten.' }, { n: 'Ausfallschritt rückwärts mit zwei Kettlebells', eq: ['kb2'], r: [8, 14], h: 'Eine Kettlebell in jeder Hand, Oberkörper aufrecht.' }] },
  { id: 'bw_lunge', p: 'knie', fam: 'ausfall', st: ['knie', 'huefte', 'knoechel'], uni: true, start: [0, 0, 1], steps: [
    { n: 'Ausfallschritt rückwärts', r: [8, 14], h: 'Bei Bedarf an der Wand festhalten.' }, { n: 'Langsamer Ausfallschritt', r: [8, 14], h: '3 Sekunden runter, dann kräftig hoch.' }] },
  { id: 'bw_abd', n: 'Bein seitlich heben im Liegen', p: 'knie', fam: 'beuge', uni: true, r: [10, 18], st: ['huefte'], h: 'Auf der Seite liegen, oberes Bein gestreckt heben.' },
  // Hüfte / Beinrückseite
  { id: 'lh_rdl', n: 'Kreuzheben mit fast gestreckten Beinen (Langhantel)', p: 'huefte', fam: 'heben', eq: ['lh'], load: 'lh', f: 0.35, lv: 1, st: ['ruecken', 'huefte', 'handgelenk'], h: 'Po nach hinten schieben, Rücken gerade, Stange nah am Bein.' },
  { id: 'kh_rdl', n: 'Kreuzheben mit fast gestreckten Beinen (Kurzhanteln)', p: 'huefte', fam: 'heben', eq: ['kh', 'kh2'], load: 'kh', f: 0.14, st: ['ruecken', 'huefte'], h: 'Po nach hinten schieben, Rücken gerade.' },
  { id: 'kb_dl', p: 'huefte', fam: 'heben', eq: ['kb'], load: 'kb', f: 0.28, st: ['ruecken', 'huefte'], start: [0, 1, 1], steps: [
    { n: 'Kreuzheben mit Kettlebell', h: 'Kettlebell zwischen den Füßen, Rücken gerade, Po nach hinten.' }, { n: 'Kreuzheben mit zwei Kettlebells', eq: ['kb2'], h: 'Eine Kettlebell neben jedem Fuß, Rücken gerade.' },
    { n: 'Kreuzheben auf einem Bein mit Kettlebell', lv: 1, r: [8, 14], uni: true, h: 'Langsam, bei Bedarf mit einer Hand an der Wand festhalten.' }] },
  { id: 'bd_bridge', n: 'Hüftheben mit Band', p: 'huefte', fam: 'bruecke', eq: ['band'], load: 'band', st: ['huefte'], h: 'Band um die Oberschenkel, Hüfte hochdrücken, oben kurz halten.' },
  { id: 'bw_bridge', p: 'huefte', fam: 'bruecke', st: ['huefte'], start: [0, 0, 1], steps: [
    { n: 'Hüftheben am Boden', h: 'Rückenlage, Füße aufgestellt, Hüfte hochdrücken.' }, { n: 'Hüftheben auf einem Bein', lv: 1, r: [8, 14], uni: true, h: 'Ein Bein gestreckt, Hüfte gerade halten.' }] },
  // Drücken nach vorne
  { id: 'lh_bench', n: 'Bankdrücken mit Langhantel', p: 'druckH', fam: 'druecken', eq: ['lh', 'rack', 'bank'], load: 'lh', f: 0.3, lv: 1, st: ['schulter', 'ellenbogen', 'handgelenk'], h: 'Nur mit sicherer Ablage und am besten nicht allein.' },
  { id: 'kh_bench', n: 'Bankdrücken mit Kurzhanteln', p: 'druckH', fam: 'druecken', eq: ['kh', 'kh2', 'bank'], load: 'kh', f: 0.11, st: ['schulter', 'ellenbogen', 'handgelenk'], h: 'Langsam runter bis neben die Brust, dann hochdrücken.' },
  { id: 'kh_floor', n: 'Drücken im Liegen mit Kurzhanteln', p: 'druckH', fam: 'druecken', eq: ['kh', 'kh2'], load: 'kh', f: 0.11, st: ['schulter', 'ellenbogen', 'handgelenk'], h: 'Am Boden liegen, Oberarme kurz ablegen, dann hochdrücken.' },
  { id: 'cb_press', n: 'Brustdrücken am Kabelzug', p: 'druckH', fam: 'druecken', eq: ['kabel'], load: 'kabel', f: 0.25, st: ['schulter', 'ellenbogen', 'handgelenk'], h: 'Schultern unten lassen, langsam zurück.' },
  { id: 'bw_push', p: 'druckH', fam: 'liegestuetz', st: ['schulter', 'ellenbogen', 'handgelenk'], start: [1, 2, 3], steps: [
    { n: 'Liegestütze an der Wand', h: 'Körper gerade, Brust Richtung Wand.' }, { n: 'Liegestütze am stabilen Tisch', h: 'Hände erhöht, Körper bleibt gerade.' },
    { n: 'Liegestütze auf den Knien', h: 'Bauch fest, Brust Richtung Boden.' }, { n: 'Liegestütze', h: 'Körper gerade wie ein Brett.' }, { n: 'Liegestütze mit Füßen erhöht', lv: 1, h: 'Füße auf einem stabilen Stuhl oder Sofa.' }] },
  { id: 'kb_floor', p: 'druckH', fam: 'boden', eq: ['kb'], load: 'kb', f: 0.14, st: ['schulter', 'ellenbogen', 'handgelenk'], steps: [
    { n: 'Drücken im Liegen mit Kettlebell', uni: true, h: 'Am Boden liegen, Oberarm kurz ablegen, Handgelenk gerade.' }, { n: 'Drücken im Liegen mit zwei Kettlebells', eq: ['kb2'], h: 'Beide gleichzeitig drücken, Handgelenke gerade.' }] },
  { id: 'dips', n: 'Dips', p: 'druckH', fam: 'dips', eq: ['dips'], lv: 2, r: [8, 14], st: ['schulter', 'ellenbogen', 'handgelenk'], h: 'Nur so tief, dass es in der Schulter angenehm bleibt.' },
  { id: 'bd_press', n: 'Brustdrücken mit Band', p: 'druckH', fam: 'band', eq: ['band'], load: 'band', st: ['schulter', 'ellenbogen', 'handgelenk'], h: 'Band hinter dem Rücken, nach vorne drücken.' },
  // Ziehen nach hinten
  { id: 'cb_row', n: 'Rudern am Kabelzug', p: 'zugH', fam: 'rudern', eq: ['kabel'], load: 'kabel', f: 0.28, st: ['ellenbogen'], h: 'Aufrecht sitzen, Schulterblätter zusammenziehen.' },
  { id: 'kh_row', n: 'Rudern einarmig mit Kurzhantel', p: 'zugH', fam: 'rudern', eq: ['kh'], load: 'kh', f: 0.16, uni: true, st: ['ruecken', 'ellenbogen'], h: 'Mit der freien Hand abstützen, Ellenbogen nah am Körper hochziehen.' },
  { id: 'kb_row', p: 'zugH', fam: 'rudern', eq: ['kb'], load: 'kb', f: 0.18, st: ['ruecken', 'ellenbogen'], steps: [
    { n: 'Rudern einarmig mit Kettlebell', uni: true, h: 'Mit der freien Hand abstützen, Rücken gerade.' }, { n: 'Rudern mit zwei Kettlebells', eq: ['kb2'], lv: 1, h: 'Vorgebeugt, Rücken gerade, beide zum Bauch ziehen.' }] },
  { id: 'lh_row', n: 'Rudern mit Langhantel', p: 'zugH', fam: 'rudern2', eq: ['lh'], load: 'lh', f: 0.28, lv: 1, st: ['ruecken', 'ellenbogen', 'handgelenk'], h: 'Oberkörper vorgebeugt, Rücken gerade, Stange zum Bauch.' },
  { id: 'bd_row', n: 'Rudern mit Band', p: 'zugH', fam: 'rudern2', eq: ['band'], load: 'band', st: ['ellenbogen'], h: 'Band um die Füße oder einen festen Halt, zum Bauch ziehen.' },
  { id: 'bw_w', n: 'Arme heben in Bauchlage (W)', p: 'zugH', fam: 'boden', st: ['schulter', 'nacken', 'ruecken'], h: 'Bauchlage, Arme wie ein W, Schulterblätter zusammenziehen.' },
  { id: 'bw_wall', n: 'Wandengel', p: 'zugH', fam: 'boden', st: ['schulter'], h: 'Rücken an die Wand, Arme langsam hoch und runter schieben.' },
  { id: 'bw_scap', n: 'Schulterblätter zusammenziehen', p: 'zugH', fam: 'boden', st: [], h: 'Aufrecht stehen, Schulterblätter 2 Sekunden zusammenziehen.' },
  // Ziehen von oben
  { id: 'pull', p: 'zugV', fam: 'klimm', eq: ['klimm'], st: ['schulter', 'ellenbogen', 'handgelenk'], start: [0, 1, 2], steps: [
    { n: 'An der Klimmzugstange hängen', u: 'sec', r: [15, 40], h: 'Schultern leicht nach unten ziehen, ruhig atmen.' }, { n: 'Klimmzug langsam ablassen', r: [4, 8], h: 'Mit einem Stuhl nach oben, dann 3 bis 5 Sekunden ablassen.' },
    { n: 'Klimmzüge', r: [4, 12], h: 'Ohne Schwung, 1 bis 2 Wiederholungen vor dem Ende aufhören.' }] },
  { id: 'cb_lat', n: 'Latziehen am Kabelzug', p: 'zugV', fam: 'lat', eq: ['kabel'], load: 'kabel', f: 0.3, st: ['schulter', 'ellenbogen'], h: 'Stange zur oberen Brust, nicht in den Nacken.' },
  { id: 'bd_lat', n: 'Latziehen mit Band', p: 'zugV', fam: 'lat', eq: ['band'], load: 'band', st: ['schulter', 'ellenbogen'], h: 'Band oben sicher befestigen, zur Brust ziehen.' },
  { id: 'kh_pull', n: 'Überzug mit Kurzhantel', p: 'zugV', fam: 'lat', eq: ['kh'], load: 'kh', f: 0.1, st: ['schulter', 'nacken'], h: 'Im Liegen, Hantel mit fast gestreckten Armen hinter den Kopf und zurück.' },
  { id: 'bw_swim', n: 'Schwimmer in Bauchlage', p: 'zugV', fam: 'lat', u: 'sec', r: [20, 45], st: ['schulter', 'nacken', 'ruecken'], h: 'Arme und Beine im Wechsel leicht anheben.' },
  // Drücken über Kopf
  { id: 'kh_ohp', n: 'Schulterdrücken mit Kurzhanteln', p: 'druckV', fam: 'ueberkopf', eq: ['kh', 'kh2'], load: 'kh', f: 0.07, st: ['schulter', 'nacken', 'ellenbogen'], h: 'Bauch fest, nicht ins Hohlkreuz gehen.' },
  { id: 'lh_ohp', n: 'Schulterdrücken mit Langhantel', p: 'druckV', fam: 'ueberkopf', eq: ['lh'], load: 'lh', f: 0.2, lv: 1, st: ['schulter', 'nacken', 'ruecken', 'ellenbogen', 'handgelenk'], h: 'Bauch und Po fest, Stange nah am Gesicht vorbei.' },
  { id: 'kb_ohp', n: 'Schulterdrücken einarmig mit Kettlebell', p: 'druckV', fam: 'ueberkopf', eq: ['kb'], load: 'kb', f: 0.1, uni: true, st: ['schulter', 'nacken', 'ellenbogen', 'handgelenk'], h: 'Handgelenk gerade, Bauch fest.' },
  { id: 'bd_ohp', n: 'Schulterdrücken mit Band', p: 'druckV', fam: 'ueberkopf', eq: ['band'], load: 'band', st: ['schulter', 'nacken', 'ellenbogen'], h: 'Auf dem Band stehen, nach oben drücken.' },
  { id: 'kh_side', n: 'Seitheben mit Kurzhanteln', p: 'druckV', fam: 'seit', eq: ['kh', 'kh2'], load: 'kh', f: 0.04, st: ['schulter', 'nacken'], h: 'Arme leicht gebeugt, nur bis Schulterhöhe.' },
  { id: 'bw_pike', n: 'Liegestütze mit Po oben', p: 'druckV', fam: 'pike', r: [8, 15], st: ['schulter', 'nacken', 'ellenbogen', 'handgelenk'], h: 'Körper wie ein umgedrehtes V, Kopf Richtung Boden.' },
  // Arme
  { id: 'kh_curl', n: 'Bizeps-Curls mit Kurzhantel', p: 'arme', fam: 'curl', eq: ['kh'], load: 'kh', f: 0.07, uni: true, st: ['ellenbogen', 'handgelenk'], h: 'Oberarm bleibt am Körper, ohne Schwung.' },
  { id: 'lh_curl', n: 'Bizeps-Curls mit Langhantel', p: 'arme', fam: 'curl', eq: ['lh'], load: 'lh', f: 0.16, lv: 1, st: ['ellenbogen', 'handgelenk'], h: 'Ohne Schwung, Ellenbogen am Körper.' },
  { id: 'bd_curl', n: 'Bizeps-Curls mit Band', p: 'arme', fam: 'curl', eq: ['band'], load: 'band', st: ['ellenbogen', 'handgelenk'], h: 'Auf dem Band stehen, Oberarme bleiben ruhig.' },
  { id: 'cb_tri', n: 'Trizepsdrücken am Kabelzug', p: 'arme', fam: 'tri', eq: ['kabel'], load: 'kabel', f: 0.14, st: ['ellenbogen', 'handgelenk'], h: 'Ellenbogen am Körper, nach unten strecken.' },
  { id: 'kh_tri', n: 'Trizeps-Strecken im Liegen (Kurzhantel)', p: 'arme', fam: 'tri', eq: ['kh'], load: 'kh', f: 0.05, uni: true, st: ['ellenbogen', 'schulter', 'handgelenk'], h: 'Oberarm bleibt senkrecht, langsam beugen.' },
  { id: 'bw_tight', n: 'Enge Liegestütze am stabilen Tisch', p: 'arme', fam: 'tri', r: [8, 15], st: ['ellenbogen', 'schulter', 'handgelenk'], h: 'Hände eng, Ellenbogen nah am Körper.' },
  // Waden
  { id: 'kh_calf', n: 'Wadenheben mit Kurzhanteln', p: 'waden', eq: ['kh', 'kh2'], load: 'kh', f: 0.1, st: ['knoechel'], h: 'Langsam auf die Zehenspitzen, oben kurz halten.' },
  { id: 'kb_calf', n: 'Wadenheben mit Kettlebell', p: 'waden', eq: ['kb'], load: 'kb', f: 0.2, st: ['knoechel'], h: 'Langsam auf die Zehenspitzen, oben kurz halten.' },
  { id: 'bw_calf', n: 'Wadenheben', p: 'waden', r: [12, 20], st: ['knoechel'], h: 'An der Wand abstützen, oben kurz halten.' },
  // Rumpf
  { id: 'plank', p: 'core', fam: 'stuetz', u: 'sec', st: ['schulter', 'ruecken', 'ellenbogen'], start: [0, 1, 1], steps: [
    { n: 'Unterarmstütz auf den Knien', r: [20, 40], h: 'Bauch und Po fest, Rücken gerade.' }, { n: 'Unterarmstütz', r: [20, 60], h: 'Körper gerade wie ein Brett, weiteratmen.' }, { n: 'Unterarmstütz mit Beinheben', lv: 1, r: [20, 45], h: 'Abwechselnd ein Bein leicht anheben.' }] },
  { id: 'deadbug', n: 'Käfer in Rückenlage', p: 'core', fam: 'kaefer', r: [8, 15], uni: true, st: [], h: 'Arm und Gegenbein langsam strecken, unterer Rücken bleibt am Boden.' },
  { id: 'kb_carry', n: 'Zwei Kettlebells tragen', p: 'core', fam: 'seite', eq: ['kb', 'kb2'], load: 'kb', f: 0.2, u: 'sec', r: [20, 50], st: ['ruecken', 'schulter', 'handgelenk', 'ellenbogen', 'knoechel'], h: 'Aufrecht langsam durchs Zimmer gehen, Schultern unten.' },
  { id: 'side', n: 'Seitstütz auf den Knien', p: 'core', fam: 'seite', u: 'sec', r: [15, 40], uni: true, st: ['schulter', 'ellenbogen', 'huefte', 'knie'], h: 'Hüfte hochhalten, Körper gerade.' },
  { id: 'bird', n: 'Vierfüßler: Arm und Bein strecken', p: 'core', fam: 'seite', r: [8, 15], uni: true, st: ['handgelenk', 'knie'], h: 'Hüfte bleibt ruhig, langsam wechseln.' },
  // Ausdauer am Stück
  { id: 'rad', n: 'Radfahren', p: 'cardio', eq: ['rad'], u: 'min', r: [8, 30], st: ['knie', 'huefte'], h: 'So schnell, dass du noch in ganzen Sätzen reden kannst.' },
  { id: 'laufband', n: 'Laufband: zügig gehen oder locker laufen', p: 'cardio', eq: ['laufband'], u: 'min', r: [8, 30], st: ['knie', 'huefte', 'knoechel', 'ruecken'], h: 'So schnell, dass du noch in ganzen Sätzen reden kannst.' },
  { id: 'draussen', n: 'Draußen zügig gehen oder locker laufen', p: 'cardio', out: true, u: 'min', r: [8, 30], st: ['knie', 'huefte', 'knoechel', 'ruecken'], h: 'So schnell, dass du noch reden kannst. Bei schlechtem Wetter auf der Stelle gehen.' },
  { id: 'luftbox', n: 'Locker in die Luft boxen', p: 'cardio', u: 'min', r: [5, 15], st: ['schulter', 'ellenbogen', 'handgelenk'], h: 'Locker bleiben, Füße leicht bewegen, ruhig atmen.' },
  // Intervalle
  { id: 'seil', n: 'Seilspringen', p: 'intervall', fam: 'sprung', eq: ['seil'], u: 'sec', r: [20, 60], jump: true, st: ['knie', 'knoechel', 'huefte', 'ruecken'], h: 'Kleine, leise Sprünge.' },
  { id: 'kb_swing', n: 'Kettlebell schwingen', p: 'intervall', fam: 'schwung', eq: ['kb'], load: 'kb', f: 0.2, lv: 1, u: 'sec', r: [20, 40], st: ['ruecken', 'huefte', 'schulter', 'handgelenk'], h: 'Schwung kommt aus der Hüfte, Rücken gerade, genug Platz lassen.' },
  { id: 'hampel', n: 'Hampelmänner', p: 'intervall', fam: 'sprung', u: 'sec', r: [20, 45], jump: true, st: ['knie', 'knoechel', 'huefte', 'schulter', 'ruecken'], h: 'Leise landen, gleichmäßiges Tempo.' },
  { id: 'knieheben', n: 'Knie hoch auf der Stelle', p: 'intervall', fam: 'gehen', u: 'sec', r: [20, 45], st: ['knie', 'huefte', 'knoechel'], h: 'Zügig gehen, Knie bis Hüfthöhe, ein Fuß bleibt am Boden.' },
  { id: 'climb', n: 'Bergsteiger langsam', p: 'intervall', fam: 'stuetz', u: 'sec', r: [20, 45], st: ['handgelenk', 'schulter', 'huefte', 'knie', 'ruecken'], h: 'Liegestützposition, Knie abwechselnd nach vorne ziehen.' },
  { id: 'box_i', n: 'Schnell in die Luft boxen', p: 'intervall', fam: 'boxen', u: 'sec', r: [20, 45], st: ['schulter', 'ellenbogen', 'handgelenk'], h: 'Arme nicht ganz durchstrecken.' },
  // Beweglichkeit
  { id: 'm_katze', n: 'Katze und Kuh', p: 'mob', fam: 'm1', u: 'sec', r: [40, 60], st: ['handgelenk', 'knie', 'ruecken'], h: 'Vierfüßler, Rücken langsam rund und lang machen.' },
  { id: 'm_huefte', n: 'Hüftbeuger dehnen', p: 'mob', fam: 'm2', u: 'sec', r: [30, 50], uni: true, st: ['knie', 'huefte'], h: 'Ein Knie am Boden, Hüfte leicht nach vorne schieben.' },
  { id: 'm_brust', n: 'Brust an der Wand dehnen', p: 'mob', fam: 'm3', u: 'sec', r: [30, 50], uni: true, st: ['schulter'], h: 'Unterarm an die Wand, leicht wegdrehen.' },
  { id: 'm_bein', n: 'Beinrückseite dehnen', p: 'mob', fam: 'm4', u: 'sec', r: [30, 50], uni: true, st: ['ruecken', 'huefte', 'knie'], h: 'Im Sitzen, Rücken lang, nur bis zu einem leichten Ziehen.' },
  { id: 'm_dreh', n: 'Drehung im Liegen', p: 'mob', fam: 'm5', u: 'sec', r: [30, 50], uni: true, st: ['ruecken', 'schulter', 'huefte'], h: 'Seitenlage, oberen Arm langsam nach hinten öffnen.' },
  { id: 'm_wade', n: 'Waden an der Wand dehnen', p: 'mob', fam: 'm6', u: 'sec', r: [30, 50], uni: true, st: ['knoechel'], h: 'Hinteres Bein gestreckt, Ferse am Boden.' },
  { id: 'm_atem', n: 'Tief in den Bauch atmen', p: 'mob', fam: 'm7', u: 'sec', r: [60, 90], st: [], h: '4 Sekunden ein, 6 Sekunden aus.' }
];

export const WARM = [
  { n: '1 Minute auf der Stelle gehen', st: ['knie', 'knoechel', 'huefte'] },
  { n: '10 × Arme groß kreisen', st: ['schulter'] },
  { n: '10 × Hüfte kreisen', st: ['huefte', 'ruecken'] },
  { n: '10 leichte Kniebeugen', st: ['knie', 'huefte'] },
  { n: '10 × Schulterblätter zusammenziehen', st: [] },
  { n: '30 Sekunden Hände öffnen und schließen', st: ['handgelenk'] },
  { n: '1 Minute aufrecht stehen und tief atmen', st: [] }
];
export const COOL = [
  { n: 'Beinrückseite dehnen, 20 Sekunden je Seite', st: ['ruecken', 'huefte', 'knie'] },
  { n: 'Brust an der Wand dehnen, 20 Sekunden je Seite', st: ['schulter'] },
  { n: 'Waden dehnen, 20 Sekunden je Seite', st: ['knoechel'] },
  { n: '1 Minute ruhig atmen', st: [] }
];
