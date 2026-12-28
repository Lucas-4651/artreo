import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ORIGIN = process.env.PROD_URL || 'https://artreo.onrender.com';
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD || 'Artreo-Lamba-2026';

// Charge .env sans l’imprimer.
for (const raw of fs.readFileSync(path.join(ROOT, '.env'), 'utf8').split(/\r?\n/)) {
  const line = raw.trim();
  if (!line || line.startsWith('#')) continue;
  const i = line.indexOf('=');
  if (i < 0) continue;
  const key = line.slice(0, i).trim();
  let val = line.slice(i + 1).trim();
  if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) val = val.slice(1, -1);
  if (process.env[key] === undefined) process.env[key] = val;
}

const require = createRequire(path.join(ROOT, 'package.json'));
const { Client } = require('pg');
const { removeImage } = require(path.join(ROOT, 'src/upload.js'));

const db = new Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
await db.connect();

const TS = Date.now().toString(36);
const PREFIX = `e2e-prod-${TS}`;
const EMAIL_VISITOR = `${PREFIX}-visitor@example.test`;
const EMAIL_ARTIST = `${PREFIX}-artist@example.test`;
const EMAIL_ADMINUSER = `${PREFIX}-user@example.test`;
const PASS_VISITOR = 'Visiteur-Test-2026!';
const PASS_VISITOR_NEW = 'Visiteur-Nouveau-2026!';
const PASS_ARTIST = 'Artiste-Test-2026!';
const PASS_ADMINUSER = 'User-Test-2026!';
const ARTIST_TITLE = `E2E Oeuvre ${TS}`;
const ARTIST_TITLE_2 = `E2E Brouillon ${TS}`;
const CAT_FR = `E2E Cat ${TS}`;
const CAT_MG = `E2E Sokajy ${TS}`;
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZQmcAAAAASUVORK5CYII=',
  'base64',
);
const PNG2 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAQAAABFaP0WAAAADUlEQVR42mNk+M/wHwAF/gL+X7dWAAAAAElFTkSuQmCC',
  'base64',
);

const results = [];
let failures = 0;
function check(cond, msg) {
  if (!cond) throw new Error(msg);
}
async function step(name, fn) {
  try {
    const detail = await fn();
    results.push({ name, ok: true, detail });
    console.log(`PASS ${name}${detail ? ` — ${detail}` : ''}`);
    return detail;
  } catch (error) {
    failures += 1;
    results.push({ name, ok: false, error: error.message });
    console.log(`FAIL ${name} — ${error.message}`);
    return null;
  }
}

class Browser {
  constructor(label) {
    this.label = label;
    this.jar = new Map();
  }
  cookieHeader() {
    return [...this.jar.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
  }
  storeCookies(setCookies) {
    for (const sc of setCookies || []) {
      const [pair, ...attrs] = sc.split(';');
      const eq = pair.indexOf('=');
      if (eq < 0) continue;
      const name = pair.slice(0, eq).trim();
      const value = pair.slice(eq + 1).trim();
      const lower = attrs.map((a) => a.trim().toLowerCase());
      const expired = lower.some(
        (a) => a === 'max-age=0' || a.startsWith('expires=thu, 01 jan 1970') || a.startsWith('expires=thu, 01 jan 1970'),
      );
      if (!value || expired) this.jar.delete(name);
      else this.jar.set(name, value);
    }
  }
  csrf() {
    return this.jar.get('artreo_csrf') || null;
  }
}

async function request(b, method, pathname, opts = {}) {
  const headers = { ...(opts.headers || {}) };
  const cookie = b ? b.cookieHeader() : '';
  if (cookie) headers.cookie = cookie;
  const csrfToken = opts.csrf ? b?.csrf() : null;
  if (opts.csrf) {
    if (!csrfToken) throw new Error('Jeton CSRF absent du navigateur de test');
    headers['x-csrf-token'] = csrfToken;
  }
  let body = opts.body;
  if (opts.form) {
    headers['content-type'] = 'application/x-www-form-urlencoded';
    body = new URLSearchParams();
    for (const [k, v] of Object.entries(opts.form)) {
      if (v !== undefined && v !== null) body.append(k, String(v));
    }
  } else if (opts.json !== undefined) {
    headers['content-type'] = 'application/json';
    body = JSON.stringify(opts.json);
  } else if (csrfToken) {
    // Un vrai navigateur envoie toujours le champ caché _csrf : cela garantit
    // que express.urlencoded fournit bien un objet req.body aux routes.
    headers['content-type'] = 'application/x-www-form-urlencoded';
    body = new URLSearchParams({ _csrf: csrfToken }).toString();
  }
  const resp = await fetch(`${ORIGIN}${pathname}`, { method, headers, body, redirect: 'manual' });
  const setCookies = typeof resp.headers.getSetCookie === 'function' ? resp.headers.getSetCookie() : [];
  if (b) b.storeCookies(setCookies);
  if (opts.binary) {
    const buf = Buffer.from(await resp.arrayBuffer());
    return { status: resp.status, headers: resp.headers, setCookies, buf };
  }
  const text = await resp.text();
  return { status: resp.status, headers: resp.headers, setCookies, text, location: resp.headers.get('location') };
}

async function requestMultipart(b, pathname, fields = {}, files = [], opts = {}) {
  const headers = { ...(opts.headers || {}) };
  const cookie = b.cookieHeader();
  if (cookie) headers.cookie = cookie;
  if (opts.csrf !== false) {
    if (!b.csrf()) throw new Error('Jeton CSRF absent');
    headers['x-csrf-token'] = b.csrf();
  }
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) {
    if (v !== undefined && v !== null) fd.append(k, String(v));
  }
  for (const f of files) {
    fd.append(f.field, new Blob([f.bytes], { type: f.mime }), f.filename);
  }
  const resp = await fetch(`${ORIGIN}${pathname}`, { method: 'POST', headers, body: fd, redirect: 'manual' });
  const setCookies = typeof resp.headers.getSetCookie === 'function' ? resp.headers.getSetCookie() : [];
  b.storeCookies(setCookies);
  const text = await resp.text();
  return { status: resp.status, headers: resp.headers, setCookies, text, location: resp.headers.get('location') };
}

async function fetchBinary(pathname) {
  const resp = await fetch(`${ORIGIN}${pathname}`, { redirect: 'manual' });
  const buf = Buffer.from(await resp.arrayBuffer());
  return { status: resp.status, headers: resp.headers, buf };
}

async function dbRow(sql, params = []) {
  const r = await db.query(sql, params);
  return r.rows[0] || null;
}
async function dbRows(sql, params = []) {
  const r = await db.query(sql, params);
  return r.rows;
}

function locPath(res) {
  if (!res.location) return '';
  try {
    const u = new URL(res.location, ORIGIN);
    return `${u.pathname}${u.search}${u.hash}`;
  } catch {
    return res.location;
  }
}

const htmlEsc = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&#34;').replace(/'/g, '&#39;');

async function login(b, email, password, expectedStatus = 302) {
  const getLogin = await request(b, 'GET', '/connexion');
  check(getLogin.status === 200, `/connexion attendu 200, reçu ${getLogin.status}`);
  check(Boolean(b.csrf()), 'cookie CSRF absent après /connexion');
  const r = await request(b, 'POST', '/auth/connexion', {
    form: { email, password },
    csrf: true,
  });
  check(r.status === expectedStatus, `connexion ${email} attendu ${expectedStatus}, reçu ${r.status}`);
  return r;
}

async function logout(b) {
  const r = await request(b, 'POST', '/auth/sortir', { csrf: true });
  check(r.status === 302, `déconnexion attendue 302, reçu ${r.status}`);
  return r;
}

const trackedUploads = new Set();
const uploaded = (p) => {
  if (p && p.startsWith('/uploads/')) trackedUploads.add(p);
  return p;
};

// État partagé entre les étapes.
const state = {};
let seededAdmin = null;

try {
  const baseline = {};
  for (const t of ['users', 'artworks', 'categories', 'comments', 'favorites', 'messages']) {
    baseline[t] = (await dbRow(`SELECT count(*)::int AS n FROM ${t}`)).n;
  }
  state.baseline = baseline;
  console.log('État initial:', JSON.stringify(baseline));

  const seededWork = await dbRow(
    "SELECT id, slug, title, views, price FROM artworks WHERE status = 'published' ORDER BY id LIMIT 1",
  );
  const seededArtist = await dbRow(
    "SELECT id, name FROM users WHERE role = 'artist' AND status = 'active' ORDER BY id LIMIT 1",
  );
  seededAdmin = await dbRow(
    "SELECT id, email FROM users WHERE role = 'admin' AND status = 'active' ORDER BY id LIMIT 1",
  );
  const category = await dbRow('SELECT id, slug FROM categories ORDER BY id LIMIT 1');
  const seededMessage = await dbRow('SELECT id FROM messages ORDER BY id LIMIT 1');
  check(seededWork && seededArtist && seededAdmin && category && seededMessage, 'Données de démo introuvables');

  /* ============================== 1. Public ============================== */
  console.log('\n--- 1. Pages publiques, sécurité, API ---');
  const anon = new Browser('anon');
  state.anon = anon;
  const admin = new Browser('admin');
  state.admin = admin;
  const visitor = new Browser('visitor');
  state.visitor = visitor;
  const artist = new Browser('artist');
  state.artist = artist;

  await step('Healthcheck /healthz', async () => {
    const r = await request(anon, 'GET', '/healthz');
    check(r.status === 200, `statut ${r.status}`);
    const j = JSON.parse(r.text);
    check(j.ok === true, 'ok !== true');
    check((r.headers.get('cache-control') || '').includes('no-store'), 'cache-control no-store absent');
    return '200 {"ok":true}';
  });

  await step('En-têtes de sécurité et absence de X-Powered-By', async () => {
    const r = await request(anon, 'GET', '/');
    check(r.status === 200, `statut ${r.status}`);
    check((r.headers.get('content-security-policy') || '').includes("default-src 'self'"), 'CSP absente');
    check(r.headers.get('x-frame-options') === 'DENY', 'X-Frame-Options != DENY');
    check(r.headers.get('x-content-type-options') === 'nosniff', 'nosniff absent');
    check((r.headers.get('referrer-policy') || '') === 'strict-origin-when-cross-origin', 'Referrer-Policy');
    check((r.headers.get('strict-transport-security') || '').includes('max-age='), 'HSTS absent');
    check(!r.headers.get('x-powered-by'), 'X-Powered-By présent');
    return 'CSP, HSTS, nosniff, DENY OK';
  });

  await step('Pages publiques principales', async () => {
    const paths = [
      ['/', 'Accueil'],
      ['/oeuvres', ''],
      ['/oeuvres?tri=popular', ''],
      [`/oeuvres/${seededWork.slug}`, htmlEsc(seededWork.title)],
      ['/artistes', ''],
      [`/artistes/${seededArtist.id}`, htmlEsc(seededArtist.name)],
      [`/artistes/${seededArtist.id}/musee`, 'Musée'],
      ['/a-propos', ''],
      ['/hors-ligne', ''],
    ];
    for (const [p, needle] of paths) {
      const r = await request(anon, 'GET', p);
      check(r.status === 200, `${p} -> ${r.status}`);
      if (needle) check(r.text.includes(needle), `${p} ne contient pas "${needle}"`);
    }
    return `${paths.length} pages 200`;
  });

  await step('Aucun prix public et appels à contacter l’artiste', async () => {
    const worksPage = await request(anon, 'GET', '/oeuvres');
    check(worksPage.status === 200, `/oeuvres -> ${worksPage.status}`);
    check(worksPage.text.includes('Un coup de cœur ? Écrire à l’artiste'), 'appel au contact absent des cartes');
    check(!worksPage.text.includes('Prix croissant') && !worksPage.text.includes('Prix décroissant'), 'tri par prix encore proposé');
    const formatted =
      seededWork.price === null
        ? null
        : `${new Intl.NumberFormat('fr-FR').format(Number(seededWork.price)).replace(/\u202f|\u00a0/g, ' ')} Ar`;
    if (formatted) check(!worksPage.text.includes(formatted), `prix affiché sur /oeuvres (${formatted})`);
    const workPage = await request(anon, 'GET', `/oeuvres/${seededWork.slug}`);
    check(workPage.status === 200, `page œuvre -> ${workPage.status}`);
    check(workPage.text.includes('Cette œuvre vous parle ?'), 'appel au contact absent de la page œuvre');
    check(!/<dt>Prix<\/dt>/.test(workPage.text) && !workPage.text.includes('Prix sur demande'), 'libellé de prix encore affiché');
    if (formatted) check(!workPage.text.includes(formatted), `prix affiché sur la page œuvre (${formatted})`);
    const search = await request(anon, 'GET', '/api/recherche?q=lamba');
    const sj = JSON.parse(search.text);
    check(sj.works.length > 0 && sj.works.every((w) => !Object.prototype.hasOwnProperty.call(w, 'price')), 'prix exposé dans l’API recherche');
    const tri = await request(anon, 'GET', '/oeuvres?tri=priceAsc');
    check(tri.status === 200, `tri prix hérité -> ${tri.status}`);
    return 'prix masqués sur cartes, page œuvre et API ; appels au contact visibles';
  });

  await step('API musée et recherche', async () => {
    const m = await request(anon, 'GET', `/api/artistes/${seededArtist.id}/musee`);
    check(m.status === 200, `musée -> ${m.status}`);
    const mj = JSON.parse(m.text);
    check(mj.ok === true && mj.artist && Array.isArray(mj.works), 'réponse musée invalide');
    check(mj.works.length > 0, 'aucune œuvre dans le musée');
    const s = await request(anon, 'GET', '/api/recherche?q=lamba');
    check(s.status === 200, `recherche -> ${s.status}`);
    const sj = JSON.parse(s.text);
    check(sj.ok === true && Array.isArray(sj.works) && Array.isArray(sj.artists), 'réponse recherche invalide');
    check(sj.works.length > 0, 'recherche "lamba" sans résultat');
    const s2 = await request(anon, 'GET', '/api/recherche?q=a');
    check(JSON.parse(s2.text).works.length === 0, 'terme trop court devrait renvoyer vide');
    return `${mj.works.length} œuvres musée, ${sj.works.length} résultats recherche`;
  });

  await step('Fichiers techniques et PWA', async () => {
    const checks = [
      ['/robots.txt', ['Disallow: /admin', 'Sitemap: https://artreo.onrender.com/sitemap.xml']],
      ['/sitemap.xml', ['<urlset', `/oeuvres/${seededWork.slug}`]],
      ['/manifest.webmanifest', ['name', 'start_url']],
      ['/css/app.css', ['']],
      ['/js/app.js', ['']],
      ['/art/work-01.svg', ['<svg']],
    ];
    for (const [p, needles] of checks) {
      const r = await request(anon, 'GET', p);
      check(r.status === 200, `${p} -> ${r.status}`);
      for (const n of needles) check(r.text.includes(n), `${p} ne contient pas ${n}`);
    }
    if (checks[2]) JSON.parse((await request(anon, 'GET', '/manifest.webmanifest')).text);
    const av = await request(anon, 'GET', `/avatar/${seededArtist.id}`);
    check([200, 302].includes(av.status), `/avatar -> ${av.status}`);
    const notFound = await request(anon, 'GET', '/page-inexistante-e2e');
    check(notFound.status === 404, `404 attendu, reçu ${notFound.status}`);
    const missingArt = await request(anon, 'GET', '/oeuvres/oeuvre-inexistante-e2e');
    check(missingArt.status === 404, `œuvre absente -> ${missingArt.status}`);
    return 'robots, sitemap, manifest, assets, avatar, 404 OK';
  });

  await step('Langue mg/fr et CSRF anonyme', async () => {
    const b = new Browser('lang');
    const r = await request(b, 'GET', '/?lang=mg');
    check(r.status === 200, `statut ${r.status}`);
    check((r.headers.get('set-cookie') || '').includes('artreo_lang=mg'), 'cookie langue mg absent');
    const r2 = await request(b, 'GET', '/?lang=fr');
    check(r2.status === 200, `retour fr ${r2.status}`);
    check(b.jar.get('artreo_lang') === 'fr', `langue=${b.jar.get('artreo_lang')}`);
    const loginPage = await request(anon, 'GET', '/connexion');
    check(loginPage.status === 200, '/connexion');
    const sc = loginPage.setCookies.join('|');
    check(sc.includes('artreo_csrf='), 'cookie CSRF absent');
    check(/artreo_csrf=[^;]+;[^|]*HttpOnly/i.test(sc.replace(/\|/g, ' ')) || sc.toLowerCase().includes('httponly'), 'CSRF HttpOnly');
    return 'bascule langue et cookie CSRF OK';
  });

  await step('Favori anonyme refusé et CSRF API obligatoire', async () => {
    const b = new Browser('api-anon');
    await request(b, 'GET', '/connexion');
    const noCsrf = await request(b, 'POST', `/api/favoris/${seededWork.id}`);
    check(noCsrf.status === 419, `sans CSRF attendu 419, reçu ${noCsrf.status}`);
    const r = await request(b, 'POST', `/api/favoris/${seededWork.id}`, { csrf: true });
    check(r.status === 401, `anonyme attendu 401, reçu ${r.status}`);
    check(JSON.parse(r.text).ok === false, 'JSON invalide');
    return '419 sans CSRF, 401 sans session';
  });

  await step('Connexion invalide refusée et CSRF obligatoire', async () => {
    const b = new Browser('bad-login');
    await request(b, 'GET', '/connexion');
    const bad = await request(b, 'POST', '/auth/connexion', {
      form: { email: EMAIL_VISITOR, password: 'Mauvais-Mot-De-Passe-2026!' },
      csrf: true,
    });
    check(bad.status === 401, `mauvais mot de passe -> ${bad.status}`);
    check(!b.jar.get('artreo_sid'), 'session créée sur mauvais mot de passe');
    const b2 = new Browser('no-csrf-login');
    await request(b2, 'GET', '/connexion');
    const noCsrf = await request(b2, 'POST', '/auth/connexion', {
      form: { email: seededAdmin.email, password: ADMIN_PASSWORD },
    });
    check(noCsrf.status === 302, `connexion sans CSRF -> ${noCsrf.status}`);
    check(!b2.jar.get('artreo_sid'), 'session créée sans CSRF');
    return '401 mauvais mot de passe, 302 sans CSRF et aucune session';
  });

  /* ============================== 2. Admin ============================== */
  console.log('\n--- 2. Admin, catégories, utilisateurs ---');
  await step('Connexion admin et pages admin', async () => {
    const r = await login(admin, seededAdmin.email, ADMIN_PASSWORD, 302);
    check(locPath(r) === '/admin', `redirection ${locPath(r)}`);
    const sidCookie = r.setCookies.find((s) => s.startsWith('artreo_sid='));
    check(sidCookie, 'cookie de session absent');
    check(/HttpOnly/i.test(sidCookie), 'session sans HttpOnly');
    check(/Secure/i.test(sidCookie), 'session sans Secure');
    check(/SameSite=Lax/i.test(sidCookie), 'session sans SameSite=Lax');
    for (const p of ['/admin', '/admin/utilisateurs', '/admin/oeuvres', '/admin/categories', '/admin/commentaires']) {
      const page = await request(admin, 'GET', p);
      check(page.status === 200, `${p} -> ${page.status}`);
    }
    return '6 pages admin 200, cookie de session sécurisé';
  });

  await step('Admin CRUD catégorie', async () => {
    const create = await request(admin, 'POST', '/admin/categories', {
      form: { name_fr: CAT_FR, name_mg: CAT_MG, position: '999' },
      csrf: true,
    });
    check(create.status === 302, `création -> ${create.status}`);
    const cat = await dbRow('SELECT * FROM categories WHERE name_fr = $1', [CAT_FR]);
    check(cat, 'catégorie non créée en base');
    state.catId = cat.id;
    const list = await request(admin, 'GET', '/admin/categories');
    check(list.text.includes(CAT_FR), 'catégorie absente de la liste');
    const edit = await request(admin, 'POST', `/admin/categories/${cat.id}`, {
      form: { name_fr: `${CAT_FR} mod`, name_mg: CAT_MG, position: '998' },
      csrf: true,
    });
    check(edit.status === 302, `édition -> ${edit.status}`);
    const cat2 = await dbRow('SELECT * FROM categories WHERE id = $1', [cat.id]);
    check(cat2.name_fr === `${CAT_FR} mod` && cat2.position === 998, 'catégorie non mise à jour');
    const del = await request(admin, 'POST', `/admin/categories/${cat.id}/supprimer`, { csrf: true });
    check(del.status === 302, `suppression -> ${del.status}`);
    check(!(await dbRow('SELECT 1 FROM categories WHERE id = $1', [cat.id])), 'catégorie encore en base');
    return 'création, édition, suppression OK';
  });

  await step('Admin CRUD utilisateur + suspension bloque connexion', async () => {
    const create = await request(admin, 'POST', '/admin/utilisateurs', {
      form: {
        name: 'E2E User',
        email: EMAIL_ADMINUSER,
        password: PASS_ADMINUSER,
        role: 'visitor',
        status: 'active',
        city: 'Antananarivo',
      },
      csrf: true,
    });
    check(create.status === 302, `création user -> ${create.status}`);
    const user = await dbRow('SELECT * FROM users WHERE email = $1', [EMAIL_ADMINUSER]);
    check(user && user.role === 'visitor' && user.status === 'active', 'utilisateur non créé');
    state.adminUserId = user.id;
    const edit = await request(admin, 'POST', `/admin/utilisateurs/${user.id}`, {
      form: {
        name: 'E2E User Modifié',
        email: EMAIL_ADMINUSER,
        role: 'visitor',
        status: 'active',
        city: 'Toamasina',
        bio: 'Profil test',
        password: '',
      },
      csrf: true,
    });
    check(edit.status === 302, `édition user -> ${edit.status}`);
    const user2 = await dbRow('SELECT * FROM users WHERE id = $1', [user.id]);
    check(user2.name === 'E2E User Modifié' && user2.city === 'Toamasina', 'utilisateur non mis à jour');
    const susp = await request(admin, 'POST', `/admin/utilisateurs/${user.id}/statut`, { csrf: true });
    check(susp.status === 302, `suspension -> ${susp.status}`);
    check((await dbRow('SELECT status FROM users WHERE id = $1', [user.id])).status === 'suspended', 'statut non suspendu');
    const bLogin = new Browser('suspended');
    const blocked = await login(bLogin, EMAIL_ADMINUSER, PASS_ADMINUSER, 403);
    check(!bLogin.jar.get('artreo_sid'), 'session créée pour un compte suspendu');
    check(blocked.text.includes('suspendu') || blocked.text.includes('suspend'), 'message de suspension absent');
    const react = await request(admin, 'POST', `/admin/utilisateurs/${user.id}/statut`, { csrf: true });
    check(react.status === 302, `réactivation -> ${react.status}`);
    check((await dbRow('SELECT status FROM users WHERE id = $1', [user.id])).status === 'active', 'statut non réactivé');
    return 'création, édition, suspension (403), réactivation OK';
  });

  /* ============================== 3. Visiteur ============================== */
  console.log('\n--- 3. Inscription visiteur, profil, favoris ---');
  await step('Inscription visiteur + session', async () => {
    const get = await request(visitor, 'GET', '/rejoindre');
    check(get.status === 200, `GET /rejoindre -> ${get.status}`);
    const r = await request(visitor, 'POST', '/auth/rejoindre', {
      form: { name: 'Visiteur E2E', email: EMAIL_VISITOR, password: PASS_VISITOR, role: 'visitor' },
      csrf: true,
    });
    check(r.status === 302 && locPath(r) === '/moi', `inscription -> ${r.status} ${locPath(r)}`);
    const user = await dbRow('SELECT * FROM users WHERE email = $1', [EMAIL_VISITOR]);
    check(user && user.role === 'visitor' && user.status === 'active', 'utilisateur visiteur absent');
    check(!user.password_hash.includes(PASS_VISITOR), 'mot de passe stocké en clair');
    state.visitorId = user.id;
    const dash = await request(visitor, 'GET', '/moi');
    check(dash.status === 200 && dash.text.includes('Visiteur'), `dashboard visiteur ${dash.status}`);
    const forbiddenArtist = await request(visitor, 'GET', '/atelier');
    check(forbiddenArtist.status === 403, `visiteur /atelier -> ${forbiddenArtist.status}`);
    const forbiddenAdmin = await request(visitor, 'GET', '/admin');
    check(forbiddenAdmin.status === 403, `visiteur /admin -> ${forbiddenAdmin.status}`);
    const anonDash = await request(new Browser('anon-dash'), 'GET', '/moi');
    check(anonDash.status === 302 && locPath(anonDash).startsWith('/connexion'), 'anonyme /moi non redirigé');
    return `id=${user.id}, isolation rôles OK`;
  });

  await step('Inscription en double refusée', async () => {
    const dup = new Browser('dup');
    await request(dup, 'GET', '/rejoindre');
    const r = await request(dup, 'POST', '/auth/rejoindre', {
      form: { name: 'Doublon', email: EMAIL_VISITOR, password: 'Doublon-Test-2026!', role: 'visitor' },
      csrf: true,
    });
    check(r.status === 409, `doublon attendu 409, reçu ${r.status}`);
    check(!dup.jar.get('artreo_sid'), 'session créée pour un doublon');
    return '409 OK';
  });

  await step('Profil : upload avatar + cover vers S3 puis suppression avatar', async () => {
    const url = await requestMultipart(
      visitor,
      '/moi/profil',
      {
        name: 'Visiteur E2E Modifié',
        city: 'Antsirabe',
        phone: '+261 34 00 000 00',
        website: 'https://example.test',
        instagram: '@e2e',
        facebook: '',
        bio: 'Bio de test production',
        bio_mg: '',
      },
      [
        { field: 'avatar', bytes: PNG, mime: 'image/png', filename: 'avatar-e2e.png' },
        { field: 'cover', bytes: PNG2, mime: 'image/png', filename: 'cover-e2e.png' },
      ],
    );
    check(url.status === 302 && locPath(url) === '/moi/profil', `profil -> ${url.status} ${locPath(url)}`);
    const user = await dbRow('SELECT * FROM users WHERE id = $1', [state.visitorId]);
    check(user.name === 'Visiteur E2E Modifié' && user.city === 'Antsirabe', 'profil non mis à jour');
    check(user.avatar && user.avatar.startsWith('/uploads/'), 'avatar non stocké');
    check(user.cover && user.cover.startsWith('/uploads/'), 'cover non stocké');
    state.avatarPath = uploaded(user.avatar);
    state.visitorCoverPath = uploaded(user.cover);
    const av = await fetchBinary(state.avatarPath);
    check(av.status === 200 && av.buf.equals(PNG), `avatar S3 ${av.status}`);
    check((av.headers.get('content-type') || '').includes('image/png'), 'type avatar invalide');
    check((av.headers.get('cache-control') || '').includes('immutable'), 'cache-control avatar');
    const cv = await fetchBinary(state.visitorCoverPath);
    check(cv.status === 200 && cv.buf.equals(PNG2), `cover S3 ${cv.status}`);
    const prof = await request(visitor, 'GET', '/moi/profil');
    check(prof.status === 200 && prof.text.includes('Visiteur E2E Modifié'), 'profil non affiché');

    const bad = await requestMultipart(
      visitor,
      '/moi/profil',
      { name: 'Visiteur E2E Modifié' },
      [{ field: 'avatar', bytes: Buffer.from('not an image'), mime: 'text/plain', filename: 'bad.txt' }],
      { headers: { referer: `${ORIGIN}/moi/profil` } },
    );
    check(bad.status === 302, `fichier invalide -> ${bad.status}`);
    const userAfterBad = await dbRow('SELECT avatar FROM users WHERE id = $1', [state.visitorId]);
    check(userAfterBad.avatar === user.avatar, 'avatar modifié malgré fichier invalide');

    const rm = await requestMultipart(visitor, '/moi/profil', {
      name: 'Visiteur E2E Modifié',
      remove_avatar: '1',
    });
    check(rm.status === 302, `suppression avatar -> ${rm.status}`);
    const user2 = await dbRow('SELECT avatar, cover FROM users WHERE id = $1', [state.visitorId]);
    check(user2.avatar === null, 'avatar non supprimé en base');
    check(user2.cover === user.cover, 'cover supprimé par erreur');
    const avGone = await fetchBinary(state.avatarPath);
    check(avGone.status === 404, `ancien avatar toujours accessible (${avGone.status})`);
    return `avatar ${state.avatarPath} + cover ${state.visitorCoverPath} lus depuis S3, avatar supprimé`;
  });

  await step('Favoris visiteur (API + page)', async () => {
    const toggle = await request(visitor, 'POST', `/api/favoris/${seededWork.id}`, { csrf: true });
    check(toggle.status === 200, `favori -> ${toggle.status}`);
    const j = JSON.parse(toggle.text);
    check(j.ok === true && j.favorited === true && j.count >= 1, 'réponse favori invalide');
    const favPage = await request(visitor, 'GET', '/moi/favoris');
    check(favPage.status === 200 && favPage.text.includes(htmlEsc(seededWork.title)), 'favori absent de /moi/favoris');
    const off = await request(visitor, 'POST', `/api/favoris/${seededWork.id}`, { csrf: true });
    const j2 = JSON.parse(off.text);
    check(j2.ok === true && j2.favorited === false, 'retrait favori invalide');
    const noCsrf = await request(visitor, 'POST', `/api/favoris/${seededWork.id}`);
    check(noCsrf.status === 419, `favori sans CSRF -> ${noCsrf.status}`);
    return 'ajout, affichage, retrait, CSRF 419 OK';
  });

  /* ============================== 4. Artiste ============================== */
  console.log('\n--- 4. Artiste, œuvres, images S3 ---');
  await step('Inscription artiste + accès atelier', async () => {
    const get = await request(artist, 'GET', '/rejoindre');
    check(get.status === 200, `/rejoindre -> ${get.status}`);
    const r = await request(artist, 'POST', '/auth/rejoindre', {
      form: { name: 'Artiste E2E', email: EMAIL_ARTIST, password: PASS_ARTIST, role: 'artist' },
      csrf: true,
    });
    check(r.status === 302 && locPath(r) === '/atelier/oeuvres/nouvelle', `inscription artiste -> ${r.status} ${locPath(r)}`);
    const user = await dbRow('SELECT * FROM users WHERE email = $1', [EMAIL_ARTIST]);
    check(user && user.role === 'artist', 'artiste absent');
    state.artistId = user.id;
    for (const p of ['/atelier', '/atelier/oeuvres', '/atelier/oeuvres/nouvelle', '/atelier/commentaires']) {
      const page = await request(artist, 'GET', p);
      check(page.status === 200, `${p} -> ${page.status}`);
    }
    const forbidden = await request(artist, 'GET', '/admin');
    check(forbidden.status === 403, `artiste /admin -> ${forbidden.status}`);
    return `id=${user.id}, atelier 200, /admin 403`;
  });

  await step('Création œuvre brouillon sans image', async () => {
    const r = await requestMultipart(artist, '/atelier/oeuvres', {
      title: ARTIST_TITLE,
      title_mg: '',
      category_id: category.id,
      year: '2026',
      medium: 'Test numérique',
      medium_mg: '',
      dimensions: '10 × 10 cm',
      price: '12345',
      description: 'Œuvre créée par le test E2E production.',
      description_mg: '',
      status: 'draft',
    });
    check(r.status === 302 && locPath(r).startsWith('/atelier/oeuvres/'), `création -> ${r.status} ${locPath(r)}`);
    const work = await dbRow('SELECT * FROM artworks WHERE artist_id = $1 AND title = $2', [state.artistId, ARTIST_TITLE]);
    check(work && work.status === 'draft' && work.cover === null, 'œuvre brouillon invalide');
    check(work.slug.startsWith('e2e-oeuvre-'), `slug inattendu ${work.slug}`);
    state.workId = work.id;
    state.workSlug = work.slug;
    const page = await request(artist, 'GET', `/atelier/oeuvres/${work.id}`);
    check(page.status === 200 && page.text.includes(ARTIST_TITLE), 'formulaire œuvre inaccessible');
    return `id=${work.id}, slug=${work.slug}`;
  });

  await step('Upload galerie S3, couverture, suppression images', async () => {
    const up = await requestMultipart(artist, `/atelier/oeuvres/${state.workId}/images`, {}, [
      { field: 'images', bytes: PNG, mime: 'image/png', filename: 'img-b.png' },
      { field: 'images', bytes: PNG2, mime: 'image/png', filename: 'img-c.png' },
    ]);
    check(up.status === 302, `upload galerie -> ${up.status}`);
    const imgs = await dbRows('SELECT * FROM artwork_images WHERE artwork_id = $1 ORDER BY position, id', [state.workId]);
    check(imgs.length === 2, `images en base: ${imgs.length}`);
    state.galleryB = { id: imgs[0].id, path: uploaded(imgs[0].path) };
    state.galleryC = { id: imgs[1].id, path: uploaded(imgs[1].path) };
    check(imgs[0].path.startsWith('/uploads/') && imgs[1].path.startsWith('/uploads/'), 'chemins uploads invalides');
    for (const [p, expected] of [[state.galleryB.path, PNG], [state.galleryC.path, PNG2]]) {
      const img = await fetchBinary(p);
      check(img.status === 200 && img.buf.equals(expected), `${p} -> ${img.status}`);
    }
    let work = await dbRow('SELECT cover FROM artworks WHERE id = $1', [state.workId]);
    check(work.cover === imgs[0].path, 'première image devrait être la couverture');
    const setCover = await request(artist, 'POST', `/atelier/images/${state.galleryC.id}/couverture`, { csrf: true });
    check(setCover.status === 302, `couverture -> ${setCover.status}`);
    work = await dbRow('SELECT cover FROM artworks WHERE id = $1', [state.workId]);
    check(work.cover === state.galleryC.path, 'couverture non changée');
    const delB = await request(artist, 'POST', `/atelier/images/${state.galleryB.id}/supprimer`, { csrf: true });
    check(delB.status === 302, `suppression image B -> ${delB.status}`);
    check(!(await dbRow('SELECT 1 FROM artwork_images WHERE id = $1', [state.galleryB.id])), 'image B encore en base');
    check((await fetchBinary(state.galleryB.path)).status === 404, 'image B encore sur S3');
    const delC = await request(artist, 'POST', `/atelier/images/${state.galleryC.id}/supprimer`, { csrf: true });
    check(delC.status === 302, `suppression image C -> ${delC.status}`);
    check(!(await dbRow('SELECT 1 FROM artwork_images WHERE id = $1', [state.galleryC.id])), 'image C encore en base');
    check((await fetchBinary(state.galleryC.path)).status === 404, 'image C encore sur S3');
    work = await dbRow('SELECT cover FROM artworks WHERE id = $1', [state.workId]);
    check(work.cover === null, 'couverture non vidée après suppression');
    return '2 images S3 lues, couverture changée, 2 images supprimées et 404';
  });

  await step('Édition œuvre, cover S3 et publication', async () => {
    const edit = await requestMultipart(
      artist,
      `/atelier/oeuvres/${state.workId}`,
      {
        title: ARTIST_TITLE,
        title_mg: '',
        category_id: category.id,
        year: '2026',
        medium: 'Test production',
        medium_mg: '',
        dimensions: '12 × 12 cm',
        price: '23456',
        description: 'Description mise à jour E2E.',
        description_mg: '',
        status: 'published',
      },
      [{ field: 'cover', bytes: PNG, mime: 'image/png', filename: 'cover-d.png' }],
    );
    check(edit.status === 302 && locPath(edit).startsWith(`/atelier/oeuvres/${state.workId}`), `édition -> ${edit.status}`);
    const work = await dbRow('SELECT * FROM artworks WHERE id = $1', [state.workId]);
    check(work.status === 'published', `statut=${work.status}`);
    check(work.cover && work.cover.startsWith('/uploads/'), 'cover non enregistrée');
    state.workCoverPath = uploaded(work.cover);
    check(work.medium === 'Test production' && work.price === 23456, 'champs non mis à jour');
    const img = await fetchBinary(work.cover);
    check(img.status === 200 && img.buf.equals(PNG), `cover D -> ${img.status}`);
    const pub = await request(anon, 'GET', `/oeuvres/${work.slug}`);
    check(pub.status === 200 && pub.text.includes(ARTIST_TITLE), `page œuvre -> ${pub.status}`);
    check(pub.text.includes(work.cover), 'cover absente de la page œuvre');
    check(!pub.text.includes('23 456 Ar') && !/<dt>Prix<\/dt>/.test(pub.text), 'prix affiché sur la page œuvre');
    check(pub.text.includes('Cette œuvre vous parle ?'), 'appel au contact absent de la page œuvre');
    const search = await request(anon, 'GET', `/api/recherche?q=${encodeURIComponent(ARTIST_TITLE)}`);
    const sj = JSON.parse(search.text);
    const found = sj.works.find((w) => w.id === work.id);
    check(sj.ok && found, 'œuvre absente de la recherche');
    check(!Object.prototype.hasOwnProperty.call(found, 'price'), 'prix exposé dans la recherche');
    const artistPage = await request(anon, 'GET', `/artistes/${state.artistId}`);
    check(artistPage.status === 200 && artistPage.text.includes(ARTIST_TITLE), 'œuvre absente page artiste');
    const museum = await request(anon, 'GET', `/api/artistes/${state.artistId}/musee`);
    const mj = JSON.parse(museum.text);
    check(mj.ok && mj.works.some((w) => w.id === work.id), 'œuvre absente API musée');
    return `publiée, cover ${work.cover}, visible recherche/artiste/musée`;
  });

  await step('Création seconde œuvre brouillon (pour suppression admin)', async () => {
    const r = await requestMultipart(artist, '/atelier/oeuvres', {
      title: ARTIST_TITLE_2,
      category_id: category.id,
      status: 'draft',
      medium: 'Test',
      description: 'Brouillon à supprimer par admin.',
    });
    check(r.status === 302, `création brouillon -> ${r.status}`);
    const work = await dbRow('SELECT * FROM artworks WHERE artist_id = $1 AND title = $2', [state.artistId, ARTIST_TITLE_2]);
    check(work && work.status === 'draft', 'brouillon absent');
    state.work2Id = work.id;
    state.work2Slug = work.slug;
    return `id=${work.id}`;
  });

  /* ============================== 5. Admin sur œuvres ============================== */
  await step('Admin : mise en avant et archivage/publication œuvre', async () => {
    const worksPage = await request(admin, 'GET', `/admin/oeuvres?q=${encodeURIComponent(ARTIST_TITLE)}`);
    check(worksPage.status === 200 && worksPage.text.includes(ARTIST_TITLE), 'œuvre absente admin');
    let r = await request(admin, 'POST', `/admin/oeuvres/${state.workId}/une`, { csrf: true });
    check(r.status === 302, `mise en avant -> ${r.status}`);
    let work = await dbRow('SELECT featured FROM artworks WHERE id = $1', [state.workId]);
    check(work.featured === 1, 'featured devrait être 1');
    r = await request(admin, 'POST', `/admin/oeuvres/${state.workId}/une`, { csrf: true });
    check(r.status === 302, `retrait mise en avant -> ${r.status}`);
    work = await dbRow('SELECT featured FROM artworks WHERE id = $1', [state.workId]);
    check(work.featured === 0, 'featured devrait être 0');
    r = await request(admin, 'POST', `/admin/oeuvres/${state.workId}/statut`, {
      form: { status: 'archived' },
      csrf: true,
    });
    check(r.status === 302, `archivage -> ${r.status}`);
    check((await dbRow('SELECT status FROM artworks WHERE id = $1', [state.workId])).status === 'archived', 'statut archivé absent');
    const hidden = await request(anon, 'GET', `/oeuvres/${state.workSlug}`);
    check(hidden.status === 404, `œuvre archivée -> ${hidden.status}`);
    r = await request(admin, 'POST', `/admin/oeuvres/${state.workId}/statut`, {
      form: { status: 'published' },
      csrf: true,
    });
    check(r.status === 302, `republication -> ${r.status}`);
    const visible = await request(anon, 'GET', `/oeuvres/${state.workSlug}`);
    check(visible.status === 200, `œuvre republiée -> ${visible.status}`);
    return 'featured on/off, archived 404, published 200 OK';
  });

  /* ============================== 6. Commentaires ============================== */
  console.log('\n--- 6. Commentaires et modération ---');
  await step('Commentaire visiteur : création, édition, visibilité, suppression', async () => {
    const body1 = `Commentaire E2E ${TS} initial`;
    const body2 = `Commentaire E2E ${TS} modifié`;
    let r = await request(visitor, 'POST', '/commentaires', {
      form: { artwork_id: state.workId, body: body1 },
      csrf: true,
    });
    check(r.status === 302 && locPath(r) === `/oeuvres/${state.workSlug}#commentaires`, `création commentaire -> ${r.status} ${locPath(r)}`);
    const c = await dbRow('SELECT * FROM comments WHERE user_id = $1 AND artwork_id = $2 ORDER BY id DESC LIMIT 1', [state.visitorId, state.workId]);
    check(c && c.body === body1 && c.status === 'visible', 'commentaire absent');
    state.comment1Id = c.id;
    let pub = await request(anon, 'GET', `/oeuvres/${state.workSlug}`);
    check(pub.text.includes(body1), 'commentaire absent page publique');
    r = await request(visitor, 'POST', `/commentaires/${c.id}/modifier`, { form: { body: body2 }, csrf: true });
    check(r.status === 302, `édition commentaire -> ${r.status}`);
    check((await dbRow('SELECT body FROM comments WHERE id = $1', [c.id])).body === body2, 'commentaire non modifié');
    const mine = await request(visitor, 'GET', '/moi/commentaires');
    check(mine.status === 200 && mine.text.includes(body2), 'commentaire absent /moi/commentaires');
    const hide = await request(artist, 'POST', `/atelier/commentaires/${c.id}/statut`, { csrf: true });
    check(hide.status === 302, `masquage artiste -> ${hide.status}`);
    check((await dbRow('SELECT status FROM comments WHERE id = $1', [c.id])).status === 'hidden', 'commentaire non masqué');
    pub = await request(anon, 'GET', `/oeuvres/${state.workSlug}`);
    check(!pub.text.includes(body2), 'commentaire masqué toujours visible');
    const show = await request(artist, 'POST', `/atelier/commentaires/${c.id}/statut`, { csrf: true });
    check(show.status === 302, `réaffichage artiste -> ${show.status}`);
    pub = await request(anon, 'GET', `/oeuvres/${state.workSlug}`);
    check(pub.text.includes(body2), 'commentaire réaffiché absent');
    r = await request(visitor, 'POST', `/commentaires/${c.id}/supprimer`, { csrf: true });
    check(r.status === 302, `suppression commentaire -> ${r.status}`);
    check(!(await dbRow('SELECT 1 FROM comments WHERE id = $1', [c.id])), 'commentaire encore en base');
    pub = await request(anon, 'GET', `/oeuvres/${state.workSlug}`);
    check(!pub.text.includes(body2), 'commentaire supprimé encore visible');
    return 'création, édition, masquage/réaffichage artiste, suppression OK';
  });

  await step('Commentaire visiteur : modération et suppression admin', async () => {
    const body = `Commentaire admin E2E ${TS}`;
    let r = await request(visitor, 'POST', '/commentaires', {
      form: { artwork_id: state.workId, body },
      csrf: true,
    });
    check(r.status === 302, `création -> ${r.status}`);
    const c = await dbRow('SELECT * FROM comments WHERE user_id = $1 AND artwork_id = $2 ORDER BY id DESC LIMIT 1', [state.visitorId, state.workId]);
    check(c && c.body === body, 'commentaire admin test absent');
    const list = await request(admin, 'GET', '/admin/commentaires');
    check(list.status === 200 && list.text.includes(body), 'commentaire absent admin');
    const hide = await request(admin, 'POST', `/admin/commentaires/${c.id}/statut`, { csrf: true });
    check(hide.status === 302, `masquage admin -> ${hide.status}`);
    check((await dbRow('SELECT status FROM comments WHERE id = $1', [c.id])).status === 'hidden', 'statut hidden absent');
    let pub = await request(anon, 'GET', `/oeuvres/${state.workSlug}`);
    check(!pub.text.includes(body), 'commentaire masqué admin visible');
    const show = await request(admin, 'POST', `/admin/commentaires/${c.id}/statut`, { csrf: true });
    check(show.status === 302, `réaffichage admin -> ${show.status}`);
    pub = await request(anon, 'GET', `/oeuvres/${state.workSlug}`);
    check(pub.text.includes(body), 'commentaire réaffiché admin absent');
    const del = await request(admin, 'POST', `/admin/commentaires/${c.id}/supprimer`, { csrf: true });
    check(del.status === 302, `suppression admin -> ${del.status}`);
    check(!(await dbRow('SELECT 1 FROM comments WHERE id = $1', [c.id])), 'commentaire encore en base');
    return 'masquage, réaffichage, suppression admin OK';
  });

  /* ============================== 7. Messages ============================== */
  console.log('\n--- 7. Messagerie ---');
  await step('Message visiteur -> artiste, lecture, réponse, fil', async () => {
    const subject = `Sujet E2E ${TS}`;
    const body1 = `Bonjour artiste, message E2E ${TS}`;
    const body2 = `Réponse artiste E2E ${TS}`;
    let r = await request(visitor, 'POST', '/messages', {
      form: {
        to: state.artistId,
        artwork_id: state.workId,
        subject,
        body: body1,
        return_to: `/oeuvres/${state.workSlug}`,
      },
      csrf: true,
    });
    check(r.status === 302 && locPath(r) === '/messages?box=sent', `envoi message -> ${r.status} ${locPath(r)}`);
    const msg = await dbRow('SELECT * FROM messages WHERE from_user_id = $1 AND to_artist_id = $2 ORDER BY id DESC LIMIT 1', [state.visitorId, state.artistId]);
    check(msg && msg.subject === subject && msg.body === body1 && msg.read_at === null, 'message envoyé invalide');
    state.msgId = msg.id;
    const sent = await request(visitor, 'GET', '/messages?box=sent');
    check(sent.status === 200 && sent.text.includes(subject), 'message absent envoyés');
    const threadOwn = await request(visitor, 'GET', `/messages/${msg.id}`);
    check(threadOwn.status === 200 && threadOwn.text.includes(body1), 'fil expéditeur invalide');
    const inboxArtist = await request(artist, 'GET', '/messages');
    check(inboxArtist.status === 200 && inboxArtist.text.includes(subject), 'message absent boîte artiste');
    const open = await request(artist, 'GET', `/messages/${msg.id}`);
    check(open.status === 200 && open.text.includes(body1), 'ouverture message artiste');
    const msgRead = await dbRow('SELECT read_at FROM messages WHERE id = $1', [msg.id]);
    check(msgRead.read_at !== null, 'message non marqué lu');
    const reply = await request(artist, 'POST', '/messages', {
      form: { to: state.visitorId, artwork_id: state.workId, subject: `Re: ${subject}`, body: body2 },
      csrf: true,
    });
    check(reply.status === 302, `réponse artiste -> ${reply.status}`);
    const inboxVisitor = await request(visitor, 'GET', '/messages');
    check(inboxVisitor.status === 200 && inboxVisitor.text.includes(`Re: ${subject}`), 'réponse absente boîte visiteur');
    const thread = await request(visitor, 'GET', `/messages/${msg.id}`);
    check(thread.status === 200 && thread.text.includes(body1) && thread.text.includes(body2), 'fil complet incomplet');
    return 'envoi, boîtes, lecture, réponse, fil OK';
  });

  await step('Message : accès tiers interdit (403)', async () => {
    const foreign = await dbRow(
      'SELECT id FROM messages WHERE from_user_id NOT IN ($1, $2) AND to_artist_id NOT IN ($1, $2) ORDER BY id LIMIT 1',
      [state.visitorId, state.artistId],
    );
    check(foreign, 'aucun message tiers trouvé');
    const r = await request(visitor, 'GET', `/messages/${foreign.id}`);
    check(r.status === 403, `accès message tiers -> ${r.status}`);
    return `message #${foreign.id} -> 403`;
  });

  /* ============================== 8. Mot de passe / suppression visiteur ============================== */
  await step('Changement de mot de passe, déconnexion et reconnexion', async () => {
    let r = await request(visitor, 'POST', '/moi/mot-de-passe', {
      form: { current: PASS_VISITOR, password: PASS_VISITOR_NEW, confirm: PASS_VISITOR_NEW },
      csrf: true,
    });
    check(r.status === 302 && locPath(r) === '/moi/profil', `changement mdp -> ${r.status}`);
    const still = await request(visitor, 'GET', '/moi');
    check(still.status === 200, 'session courante perdue après changement mdp');
    const out = await logout(visitor);
    check(locPath(out) === '/', `redirection sortie ${locPath(out)}`);
    const afterOut = await request(visitor, 'GET', '/moi');
    check(afterOut.status === 302 && locPath(afterOut).startsWith('/connexion'), 'session encore active après sortie');
    const oldTry = await login(visitor, EMAIL_VISITOR, PASS_VISITOR, 401);
    check(!visitor.jar.get('artreo_sid'), 'session créée avec ancien mot de passe');
    const newLogin = await login(visitor, EMAIL_VISITOR, PASS_VISITOR_NEW, 302);
    check(locPath(newLogin) === '/moi', `reconnexion -> ${locPath(newLogin)}`);
    const dash = await request(visitor, 'GET', '/moi');
    check(dash.status === 200, 'dashboard inaccessible après reconnexion');
    return 'ancien mdp refusé, nouveau accepté';
  });

  await step('Suppression de compte visiteur et nettoyage S3', async () => {
    const r = await request(visitor, 'POST', '/moi/supprimer', {
      form: { password: PASS_VISITOR_NEW },
      csrf: true,
    });
    check(r.status === 302 && locPath(r) === '/', `suppression compte -> ${r.status} ${locPath(r)}`);
    check(!(await dbRow('SELECT 1 FROM users WHERE id = $1', [state.visitorId])), 'utilisateur visiteur encore en base');
    check(!(await dbRow('SELECT 1 FROM favorites WHERE user_id = $1', [state.visitorId])), 'favoris non supprimés');
    check(!(await dbRow('SELECT 1 FROM comments WHERE user_id = $1', [state.visitorId])), 'commentaires non supprimés');
    check(!(await dbRow('SELECT 1 FROM messages WHERE from_user_id = $1 OR to_artist_id = $1', [state.visitorId])), 'messages non supprimés');
    const cover = await fetchBinary(state.visitorCoverPath);
    check(cover.status === 404, `cover toujours accessible après suppression (${cover.status})`);
    return 'compte, données liées et cover S3 supprimés';
  });

  /* ============================== 9. Nettoyage artiste/admin ============================== */
  console.log('\n--- 9. Suppression œuvres, utilisateurs, déconnexion admin ---');
  await step('Artiste : suppression de son œuvre principale et cover S3', async () => {
    const r = await request(artist, 'POST', `/atelier/oeuvres/${state.workId}/supprimer`, { csrf: true });
    check(r.status === 302 && locPath(r) === '/atelier/oeuvres', `suppression œuvre -> ${r.status}`);
    check(!(await dbRow('SELECT 1 FROM artworks WHERE id = $1', [state.workId])), 'œuvre encore en base');
    check(!(await dbRow('SELECT 1 FROM artwork_images WHERE artwork_id = $1', [state.workId])), 'images encore en base');
    const cover = await fetchBinary(state.workCoverPath);
    check(cover.status === 404, `cover œuvre encore sur S3 (${cover.status})`);
    const pub = await request(anon, 'GET', `/oeuvres/${state.workSlug}`);
    check(pub.status === 404, `page œuvre supprimée -> ${pub.status}`);
    return 'œuvre, images et cover supprimés';
  });

  await step('Admin : suppression seconde œuvre, catégorie, utilisateur test et artiste', async () => {
    let r = await request(admin, 'POST', `/admin/oeuvres/${state.work2Id}/supprimer`, { csrf: true });
    check(r.status === 302, `suppression œuvre admin -> ${r.status}`);
    check(!(await dbRow('SELECT 1 FROM artworks WHERE id = $1', [state.work2Id])), 'brouillon encore en base');
    r = await request(admin, 'POST', `/admin/utilisateurs/${state.adminUserId}/supprimer`, { csrf: true });
    check(r.status === 302, `suppression utilisateur -> ${r.status}`);
    check(!(await dbRow('SELECT 1 FROM users WHERE id = $1', [state.adminUserId])), 'utilisateur admin-test encore en base');
    r = await request(admin, 'POST', `/admin/utilisateurs/${state.artistId}/supprimer`, { csrf: true });
    check(r.status === 302, `suppression artiste -> ${r.status}`);
    check(!(await dbRow('SELECT 1 FROM users WHERE id = $1', [state.artistId])), 'artiste encore en base');
    return 'brouillon, utilisateur test et artiste supprimés';
  });

  await step('Déconnexion admin', async () => {
    const out = await logout(admin);
    check(locPath(out) === '/', `redirection ${locPath(out)}`);
    const r = await request(admin, 'GET', '/admin');
    check(r.status === 302 && locPath(r).startsWith('/connexion'), `admin encore connecté (${r.status})`);
    return 'session admin supprimée';
  });

  await step('Vérification finale : aucun résidu de test, état initial restauré', async () => {
    const leftovers = [];
    for (const [table, col, pattern] of [
      ['users', 'email', `%${PREFIX}%`],
      ['artworks', 'title', `E2E %${TS}%`],
      ['categories', 'name_fr', `E2E Cat ${TS}%`],
      ['comments', 'body', `%${TS}%`],
      ['messages', 'subject', `%${TS}%`],
    ]) {
      const n = (await dbRow(`SELECT count(*)::int AS n FROM ${table} WHERE ${col} ILIKE $1`, [pattern])).n;
      if (n > 0) leftovers.push(`${table}=${n}`);
    }
    check(leftovers.length === 0, `résidus: ${leftovers.join(', ')}`);
    for (const [t, n] of Object.entries(state.baseline)) {
      const now = (await dbRow(`SELECT count(*)::int AS n FROM ${t}`)).n;
      check(now === n, `compteur ${t}: attendu ${n}, obtenu ${now}`);
    }
    for (const p of trackedUploads) {
      const img = await fetchBinary(p);
      check(img.status === 404, `objet S3 résiduel ${p} -> ${img.status}`);
    }
    return `compteurs identiques, ${trackedUploads.size} objets S3 testés absents`;
  });
} finally {
  // Filet de sécurité : nettoyage direct même si une étape a échoué.
  try {
    const tempUsers = await dbRows('SELECT id FROM users WHERE email LIKE $1', [`%${PREFIX}%`]);
    for (const u of tempUsers) await db.query('DELETE FROM users WHERE id = $1', [u.id]);
    await db.query('DELETE FROM categories WHERE name_fr LIKE $1', [`E2E Cat ${TS}%`]);
    if (seededAdmin) {
      await db.query("DELETE FROM sessions WHERE user_id = $1 AND created_at >= NOW() - INTERVAL '30 minutes'", [seededAdmin.id]);
    }
    for (const p of trackedUploads) {
      try { await removeImage(p); } catch {}
    }
  } catch (e) {
    console.error('Nettoyage de sécurité en erreur:', e.message);
  }
  await db.end();
}

console.log('\n========================================');
console.log(`RÉSULTAT PROD : ${results.filter((r) => r.ok).length} PASS / ${failures} FAIL`);
if (failures) {
  console.log('Échecs:');
  for (const r of results.filter((x) => !x.ok)) console.log(` - ${r.name}: ${r.error}`);
  process.exitCode = 1;
}
