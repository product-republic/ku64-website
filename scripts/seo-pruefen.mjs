/* Build-Prüfung nach dem Astro-Build: Titel ≤60, Beschreibung ≤160, genau eine H1, canonical, og:image absolut,
   gültiges JSON-LD. Endet bei Fehlern mit Exit 1. Ohne Abhängigkeiten; Aufruf: node scripts/seo-pruefen.mjs [dist/client-Ordner]
   Seiten mit noindex (Fehlerseite, Sprachen im Aufbau, gefilterte Listen) tragen bewusst kein canonical. */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = process.argv[2] || join(dirname(fileURLToPath(import.meta.url)), '..', 'dist', 'client');
const AUSGENOMMEN = [];

const dateien = [];
(function lauf(d) { for (const n of readdirSync(d)) { const p = join(d, n); statSync(p).isDirectory() ? lauf(p) : n.endsWith('.html') && dateien.push(p); } })(dist);

/** Tags wiederholt entfernen, bis nichts mehr übrig ist; verbliebene < und > fallen weg. */
function tagsWeg(s, ersatz = '') {
  let alt;
  do { alt = s; s = s.replace(/<[^>]*>/g, ersatz); } while (s !== alt);
  return s.replace(/[<>]/g, ersatz);
}

const text = (s) => tagsWeg(s).replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (m, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ' }[e])).replace(/\s+/g, ' ').trim();
const fehler = [];
let geprueft = 0;
for (const d of dateien) {
  const rel = relative(dist, d).replace(/\\/g, '/');
  if (AUSGENOMMEN.some((r) => r.test(rel))) continue;
  geprueft++;
  const h = readFileSync(d, 'utf8');
  const f = (t) => fehler.push(`${rel}: ${t}`);
  const titel = text((h.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '');
  if (!titel) f('Titel fehlt'); else if (titel.length > 60) f(`Titel ${titel.length} Zeichen (höchstens 60)`);
  const meta = h.match(/<meta[^>]+name="description"[^>]*>/i);
  const beschr = text(((meta || [''])[0].match(/content="([^"]*)"/) || [])[1] || '');
  if (!beschr) f('Meta-Beschreibung fehlt'); else if (beschr.length > 160) f(`Beschreibung ${beschr.length} Zeichen (höchstens 160)`);
  const h1 = (h.match(/<h1[\s>]/gi) || []).length;
  if (h1 !== 1) f(`${h1} H1 (genau eine gewollt)`);
  if (!/name="robots"[^>]+noindex/i.test(h) && !/<link[^>]+rel="canonical"[^>]+href="https?:\/\//i.test(h)) f('canonical fehlt oder nicht absolut');
  if (!/<meta[^>]+property="og:image"[^>]+content="https:\/\//i.test(h)) f('og:image fehlt oder nicht absolut https');
  // SEO-Bericht 18.12.2026: Open Graph auf /team/, /fakten/, /anamnese/ unvollständig. Jede Seite trägt alle vier.
  for (const og of ['og:title', 'og:description', 'og:url', 'og:type']) {
    const m = h.match(new RegExp(`<meta[^>]+property="${og}"[^>]*>`, 'i'));
    if (!m || !/content="[^"]+"/i.test(m[0])) f(`${og} fehlt`);
  }
  for (const m of h.matchAll(/<script[^>]+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)) {
    try { JSON.parse(m[1]); } catch { f('JSON-LD nicht gültig'); }
  }
  if (!/name="robots"[^>]+noindex/i.test(h) && !/application\/ld\+json/.test(h)) f('JSON-LD fehlt');
}
if (fehler.length) { console.error(`SEO-Prüfung: ${fehler.length} Fehler`); for (const x of fehler) console.error(' - ' + x); process.exit(1); }
console.log(`✓ SEO-Prüfung: ${geprueft} Seiten ohne Befund.`);
