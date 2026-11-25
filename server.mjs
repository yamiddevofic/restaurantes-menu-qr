// Servidor del prototipo: sirve el sitio estático y expone el asistente de IA del panel.
// Las claves de los proveedores viven solo aquí (ia-config.json o .env); el navegador nunca las recibe.
//   npm install && npm start  →  http://localhost:5188
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AiError, siteConfig, configView, devKeyOk, setSona, sonaLicense, draftProduct, generateImage, listModels, publicInfo, assistant, saveConfig, testConnection, testImg, testStt, transcribe } from './ia.mjs';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const PORT = Number(process.env.PORT) || 5188;
const PRIVATE = /^(node_modules|scripts|\.env|\.claude|\.git|server\.mjs|ia\.mjs|ia-config\.json|licencia\.json|sona\.mjs|package(-lock)?\.json)/;

// PIN del panel, comprobado aquí (no solo en el navegador) para que nadie más en la red
// pueda cambiar las claves o gastar créditos. Por defecto, el mismo de js/config.js.
const ADMIN_PIN = process.env.ADMIN_PIN || (() => {
  try { return readFileSync(join(ROOT, 'js/config.js'), 'utf8').match(/adminPin:\s*['"]([^'"]+)['"]/)?.[1]; } catch { return null; }
})() || '1234';

function authorized(req) {
  const given = Buffer.from(String(req.headers['x-admin-pin'] || ''));
  const expected = Buffer.from(ADMIN_PIN);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp',
  '.json': 'application/json; charset=utf-8', '.ico': 'image/x-icon'
};

function sendJson(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

async function readBody(req, limit) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new AiError(413, 'Petición demasiado grande.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function readJson(req) {
  const raw = await readBody(req, 20_000);
  try { return JSON.parse(raw.toString('utf8')); } catch { throw new AiError(400, 'JSON no válido.'); }
}

// ---------- Asistente para clientes (público): límites para que nadie gaste los créditos ----------
const LIMITS = { perMinute: 6, perDayIp: 60, perDay: Number(process.env.CLIENTE_IA_MAX_DIA) || 800 };
const hits = new Map(); // ip → marcas de tiempo del último día
let dayCount = { day: '', count: 0 };

function rateLimited(req) {
  const now = Date.now();
  const today = new Date().toISOString().slice(0, 10);
  if (dayCount.day !== today) { dayCount = { day: today, count: 0 }; hits.clear(); }
  if (dayCount.count >= LIMITS.perDay) return 'Por hoy el asistente ya no está disponible, pero en la carta encuentra todo lo que tenemos.';
  const ip = req.socket.remoteAddress || 'desconocida';
  const list = (hits.get(ip) || []).filter(t => now - t < 86_400_000);
  if (list.filter(t => now - t < 60_000).length >= LIMITS.perMinute) return 'Un momento, por favor: espere unos segundos antes de volver a preguntar.';
  if (list.length >= LIMITS.perDayIp) return 'Por hoy ya hizo varias consultas. Le invitamos a ver la carta completa, ¡seguro encuentra algo que le guste!';
  list.push(now);
  hits.set(ip, list);
  dayCount.count++;
  return null;
}

async function handleAssistant(req, res) {
  try {
    const limited = rateLimited(req);
    if (limited) return sendJson(res, 429, { error: limited });
    const body = await readBody(req, 60_000).then(b => JSON.parse(b.toString('utf8'))).catch(err => { throw err instanceof AiError ? err : new AiError(400, 'JSON no válido.'); });
    const started = Date.now();
    const result = await assistant(body);
    console.log(`Cliente · ${Date.now() - started} ms · «${String(body.mensaje).slice(0, 50)}» → ${result.pedidos.map(g => `${g.cantidad}×[${g.opciones}]`).join(' ') || result.recomendados.join(', ') || '—'}`);
    sendJson(res, 200, result);
  } catch (err) {
    if (err instanceof AiError) return sendJson(res, err.status, { error: err.status >= 500 ? 'Lo sentimos, algo falló. ¿Lo intentamos de nuevo? También puede ver la carta completa.' : err.message });
    console.error(err);
    sendJson(res, 500, { error: 'Error inesperado en el servidor.' });
  }
}

// Guarda la foto (ya reducida en el navegador) junto al sitio, para usarla como ruta en el menú
const PHOTOS_DIR = 'assets/platos';
async function savePhoto(buf, contentType) {
  const isWebp = buf.subarray(0, 4).toString('latin1') === 'RIFF' && buf.subarray(8, 12).toString('latin1') === 'WEBP';
  const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const isPng = buf.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  const ext = isWebp ? 'webp' : isJpeg ? 'jpg' : isPng ? 'png' : null;
  if (!ext || !/^image\//.test(String(contentType))) throw new AiError(400, 'El archivo no es una imagen válida.');
  await mkdir(join(ROOT, PHOTOS_DIR), { recursive: true });
  const name = `ia-${Date.now().toString(36)}-${randomBytes(3).toString('hex')}.${ext}`;
  await writeFile(join(ROOT, PHOTOS_DIR, name), buf);
  return { path: `${PHOTOS_DIR}/${name}`, bytes: buf.length };
}

// Rutas del asistente que requieren el PIN del panel
const ROUTES = {
  'GET /api/ia/config': () => configView(),
  'POST /api/ia/config': body => saveConfig(body),
  'POST /api/ia/modelos': body => listModels(body),
  'POST /api/ia/probar': body => testConnection(body),
  'POST /api/ia/probar-voz': body => testStt(body),
  // Suscripción de Sona: además del PIN, exige la clave de desarrollador
  'POST /api/sona': (body, req) => {
    if (!devKeyOk(req.headers['x-dev-key'])) throw new AiError(403, 'Clave de desarrollador incorrecta.');
    return setSona(body.accion, body.valor);
  },
  'POST /api/ia/probar-imagen': body => testImg(body),
  'POST /api/ia/imagen': async body => {
    const started = Date.now();
    const result = await generateImage(body);
    console.log(`Imagen · ${result.model} · ${Date.now() - started} ms${result.cost != null ? ` · US$${result.cost}` : ''}`);
    return { ...result, ms: Date.now() - started };
  },
  'POST /api/ia/imagen/guardar': Object.assign(async (_, req) => savePhoto(await readBody(req, 3_000_000), req.headers['content-type']), { raw: true }),
  // El audio llega tal cual (no JSON): hasta 10 MB, ~1 minuto de voz
  'POST /api/ia/transcribir': Object.assign(async (_, req) => {
    const started = Date.now();
    const result = await transcribe(await readBody(req, 10_000_000), req.headers['content-type']);
    console.log(`Voz · ${publicInfo().stt.label} · ${Date.now() - started} ms · ${result.text.slice(0, 60)}`);
    return result;
  }, { raw: true }),
  'POST /api/ia/producto': async body => {
    const started = Date.now();
    const product = await draftProduct(body);
    const info = publicInfo();
    console.log(`IA · ${info.label} · ${info.model} · ${Date.now() - started} ms · ${product.name}`);
    return { product, ms: Date.now() - started };
  }
};

async function handleApi(req, res, route) {
  try {
    if (!authorized(req)) return sendJson(res, 401, { error: 'Sesión vencida: vuelve a entrar con el PIN.' });
    const body = req.method === 'POST' && !route.raw ? await readJson(req) : {};
    sendJson(res, 200, await route(body, req));
  } catch (err) {
    if (err instanceof AiError) return sendJson(res, err.status, { error: err.message });
    console.error(err);
    sendJson(res, 500, { error: 'Error inesperado en el servidor.' });
  }
}

async function serveStatic(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const rel = normalize(decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html');
  const file = join(ROOT, rel);
  if (!file.startsWith(ROOT) || rel.split(sep).includes('..') || PRIVATE.test(rel)) {
    res.writeHead(404); return res.end('No encontrado');
  }
  try {
    const info = await stat(file);
    const target = info.isDirectory() ? join(file, 'index.html') : file;
    const data = await readFile(target);
    res.writeHead(200, { 'Content-Type': TYPES[extname(target).toLowerCase()] || 'application/octet-stream' });
    res.end(req.method === 'HEAD' ? undefined : data);
  } catch {
    res.writeHead(404); res.end('No encontrado');
  }
}

createServer((req, res) => {
  const path = req.url.split('?')[0];
  if (path === '/api/ia/estado') return sendJson(res, 200, publicInfo());
  if (path === '/api/ia/asistente' && req.method === 'POST') return handleAssistant(req, res);
  const route = ROUTES[`${req.method} ${path}`];
  if (route) return handleApi(req, res, route);
  if (path.startsWith('/api/')) return sendJson(res, 404, { error: 'Ruta no encontrada.' });
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
  serveStatic(req, res);
}).listen(PORT, () => {
  const info = publicInfo();
  console.log(`${siteConfig().nombre} en http://localhost:${PORT}`);
  console.log(info.enabled ? `IA: ${info.label} · ${info.model}` : `IA desactivada: ${info.problem}`);
});
