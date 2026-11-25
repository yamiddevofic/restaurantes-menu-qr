#!/usr/bin/env node
// Crea una copia de esta web para otro restaurante, con su propio nombre, logo, carta,
// fotos y color. El diseño, el panel, el servidor y Sona son los mismos.
//
//   npm run nuevo-restaurante                         → pregunta los datos uno por uno
//   npm run nuevo-restaurante -- --nombre "La Esquina" --color "#d9534f" \
//     --logo ~/logo.svg --menu ~/menu.json --fotos ~/fotos --carpeta ../la-esquina
//
// Opciones: --nombre --carpeta --ciudad --region --tipo --color --logo --logo-negro --icono --fuente --menu --fotos --portada
//           --whatsapp --lema --lema-script --descripcion --asistente --puerto --si (no preguntar)
// El formato del menú está en scripts/menu-ejemplo.json.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { randomInt } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CODE = ['index.html', 'admin.html', 'server.mjs', 'ia.mjs', 'sona.mjs', 'package.json', 'package-lock.json', '.env.example', '.gitignore', 'css/base.css', 'css/menu.css', 'css/admin.css', 'js/admin.js', 'js/menu.js', 'js/store.js', 'js/icons.js'];
const DEFAULT_HERO = '1555939594-58d7cb561ad1';

// ---------- Opciones ----------
const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (!a.startsWith('--')) continue;
  const key = a.slice(2);
  const next = process.argv[i + 1];
  if (next === undefined || next.startsWith('--')) args[key] = true;
  else { args[key] = next; i++; }
}

const slugify = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const expand = p => (p ? resolve(String(p).replace(/^~(?=$|\/)/, process.env.HOME || '~')) : '');
const fail = msg => { console.error(`\n✗ ${msg}`); process.exit(1); };

const rl = process.stdin.isTTY && !args.si ? createInterface({ input: process.stdin, output: process.stdout }) : null;
async function ask(key, question, fallback = '', { required = false } = {}) {
  if (args[key] !== undefined && args[key] !== true) return String(args[key]).trim();
  if (!rl) {
    if (required && !fallback) fail(`Falta --${key}.`);
    return fallback;
  }
  for (;;) {
    const answer = (await rl.question(`${question}${fallback ? ` [${fallback}]` : ''}: `)).trim() || fallback;
    if (answer || !required) return answer;
  }
}

// ---------- Colores: un color principal da toda la paleta de acento ----------
const hex = h => { const m = /^#?([0-9a-f]{6})$/i.exec(h.trim()); return m ? m[1].toLowerCase() : null; };
const rgb = h => [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (c, target, t) => c.map((v, i) => Math.round(v + (target[i] - v) * t));
const toHex = c => '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
function palette(h) {
  const c = rgb(h);
  return {
    accent: toHex(c), rgb: c.join(', '),
    soft: toHex(mix(c, [255, 255, 255], 0.55)),
    hi: toHex(mix(c, [255, 255, 255], 0.18)),
    lo: toHex(mix(c, [0, 0, 0], 0.1)),
    ink: toHex(mix(c, [0, 0, 0], 0.88))
  };
}

// ---------- Logos ----------
const MIME = { '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };
const xml = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));

function imageSize(buf, ext) {
  if (ext === '.png' && buf.length > 24) return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
  if (ext === '.jpg' || ext === '.jpeg') {
    for (let i = 2; i < buf.length - 9;) {
      if (buf[i] !== 0xff) { i++; continue; }
      const marker = buf[i + 1];
      if (marker >= 0xc0 && marker <= 0xc3) return { w: buf.readUInt16BE(i + 7), h: buf.readUInt16BE(i + 5) };
      i += 2 + buf.readUInt16BE(i + 2);
    }
  }
  if (ext === '.svg') {
    const txt = buf.toString('utf8');
    const vb = /viewBox=["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(txt);
    if (vb) return { w: +vb[1], h: +vb[2] };
    const w = /\swidth=["']([\d.]+)/.exec(txt), h = /\sheight=["']([\d.]+)/.exec(txt);
    if (w && h) return { w: +w[1], h: +h[1] };
  }
  return { w: 400, h: 200 };
}

// Envuelve una imagen (SVG, PNG o JPG) en un SVG con el tamaño dado
const wrap = (dataUri, w, h, { filter = '', bg = '', box } = {}) => {
  const fit = box || { x: 0, y: 0, w, h };
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
  ${filter ? '<defs><filter id="negro"><feColorMatrix type="matrix" values="0 0 0 0 0.07  0 0 0 0 0.07  0 0 0 0 0.07  0 0 0 1 0"/></filter></defs>' : ''}
  ${bg ? `<rect width="${w}" height="${h}" fill="${bg}"/>` : ''}
  <g><image href="${dataUri}" x="${fit.x}" y="${fit.y}" width="${fit.w}" height="${fit.h}" preserveAspectRatio="xMidYMid meet"${filter ? ' filter="url(#negro)"' : ''}/></g>
</svg>
`;
};

function logos(file, name, color) {
  if (file) {
    if (!existsSync(file)) fail(`No encontré el logo: ${file}`);
    const ext = extname(file).toLowerCase();
    if (!MIME[ext]) fail('El logo debe ser SVG, PNG o JPG.');
    const buf = readFileSync(file);
    const { w, h } = imageSize(buf, ext);
    const uri = `data:${MIME[ext]};base64,${buf.toString('base64')}`;
    const scale = Math.min(110 / w, 110 / h);
    return {
      // Para fondos oscuros: el SVG tal cual (se puede animar en la entrada) o la imagen envuelta
      'logo.svg': ext === '.svg' ? buf.toString('utf8') : wrap(uri, w, h),
      'logo-negro.svg': wrap(uri, w, h, { filter: true }), // impresión de los QR
      'logo-cuadrado.svg': wrap(uri, 150, 150, { bg: '#000', box: { x: 75 - (w * scale) / 2, y: 75 - (h * scale) / 2, w: w * scale, h: h * scale } })
    };
  }
  // Sin logo: el nombre como logotipo, hasta que llegue el definitivo
  const size = Math.round(Math.min(64, 760 / Math.max(6, name.length)));
  const word = fill => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 140" width="420" height="140">
  <g fill="${fill}"><text x="210" y="${70 + size * 0.35}" text-anchor="middle" font-family="Outfit, 'Segoe UI', system-ui, sans-serif" font-weight="800" font-size="${size}" letter-spacing="-1">${xml(name)}</text></g>
</svg>
`;
  const initials = name.split(/\s+/).filter(w => w.length > 2 || /^[A-ZÁÉÍÓÚÑ]/.test(w)).slice(0, 2).map(w => w[0]).join('').toUpperCase() || name[0].toUpperCase();
  return {
    'logo.svg': word('#fff'),
    'logo-negro.svg': word('#111'),
    'logo-cuadrado.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 150 150" width="150" height="150">
  <rect width="150" height="150" fill="#000"/>
  <g><text x="75" y="${initials.length > 1 ? 97 : 102}" text-anchor="middle" font-family="Outfit, 'Segoe UI', system-ui, sans-serif" font-weight="800" font-size="${initials.length > 1 ? 66 : 80}" fill="${color}">${xml(initials)}</text></g>
</svg>
`
  };
}

// ---------- Carta ----------
const STARTER = {
  categorias: [
    { nombre: 'Platos', descripcion: 'Nuestra cocina, preparada al momento.', productos: [{ nombre: 'Plato de ejemplo', precio: 20000, descripcion: 'Edítelo o elimínelo desde el panel: Menú.', etiquetas: ['Nueva'], favorito: true }] },
    { nombre: 'Bebidas', descripcion: 'Frías y naturales.', productos: [{ nombre: 'Bebida de ejemplo', precio: 6000, descripcion: 'Edítela o elimínela desde el panel: Menú.', etiquetas: [] }] }
  ]
};

function buildMenu(file, photosDir, coverFile, dest) {
  let data = STARTER;
  let baseDir = photosDir;
  if (file) {
    if (!existsSync(file)) fail(`No encontré el menú: ${file}`);
    try { data = JSON.parse(readFileSync(file, 'utf8')); } catch (e) { fail(`El menú no es un JSON válido: ${e.message}`); }
    baseDir = photosDir || dirname(file);
  }
  if (!Array.isArray(data.categorias) || !data.categorias.length) fail('El menú necesita al menos una categoría en "categorias".');

  const platos = join(dest, 'assets/platos');
  const copied = [];
  const missing = [];
  const usedIds = new Set();
  const usedFiles = new Set();
  const uniq = (base, set) => { let id = base || 'item', n = 2; while (set.has(id)) id = `${base}-${n++}`; set.add(id); return id; };

  // Una foto local se copia a assets/platos; un enlace se deja tal cual
  function photo(ref, nameHint) {
    if (!ref) return '';
    if (/^https?:\/\//.test(ref)) return ref;
    const src = [resolve(baseDir || '.', ref), expand(ref)].find(p => existsSync(p));
    if (!src) { missing.push(ref); return ''; }
    mkdirSync(platos, { recursive: true });
    const file = uniq(slugify(nameHint) || slugify(basename(ref, extname(ref))), usedFiles) + extname(src).toLowerCase();
    cpSync(src, join(platos, file));
    copied.push(file);
    return `assets/platos/${file}`;
  }

  const categories = [];
  const items = [];
  data.categorias.forEach(cat => {
    const id = uniq(slugify(cat.nombre), usedIds);
    categories.push({ id, name: String(cat.nombre || 'Categoría'), desc: String(cat.descripcion || '') });
    (cat.productos || []).forEach(p => {
      items.push({
        id: uniq(slugify(p.nombre), usedIds),
        cat: id,
        name: String(p.nombre || 'Producto'),
        price: Math.max(0, Math.round(Number(p.precio) || 0)),
        img: photo(p.foto, p.nombre),
        featured: p.favorito === true,
        tags: Array.isArray(p.etiquetas) ? p.etiquetas.map(String).slice(0, 4) : [],
        desc: String(p.descripcion || '')
      });
    });
  });

  let heroImg = DEFAULT_HERO;
  const cover = coverFile || data.portada;
  if (cover) heroImg = photo(cover, 'portada') || heroImg;
  else if (items.find(i => i.featured && i.img)) heroImg = items.find(i => i.featured && i.img).img;

  return { menu: { heroImg, categories, items }, copied, missing };
}

// ---------- Inicio ----------
console.log('\nNueva web de restaurante (mismo diseño, su propia marca)\n');
const nombre = await ask('nombre', 'Nombre del restaurante', '', { required: true });
const slug = slugify(nombre) || 'restaurante';
const carpeta = expand(await ask('carpeta', 'Carpeta donde se crea', join('..', slug)));
const ciudad = await ask('ciudad', 'Ciudad', '');
const region = await ask('region', 'Departamento o región', '');
const tipo = await ask('tipo', 'Tipo de comida (para los textos y el asistente)', 'comida');
const whatsapp = (await ask('whatsapp', 'WhatsApp que recibe los pedidos (código de país + número)', '573001234567')).replace(/\D/g, '');
const color = hex(await ask('color', 'Color principal en hexadecimal', '#e8b44b')) || fail('El color debe tener el formato #RRGGBB, por ejemplo #d9534f.');
const fuente = (await ask('fuente', 'Letra de la interfaz (nombre en Google Fonts, p. ej. Poppins)', 'Outfit')).replace(/[^\w ]/g, '').trim() || 'Outfit';
const logoFile = expand(await ask('logo', 'Logo para fondo oscuro (SVG, PNG o JPG; vacío = usar el nombre)', ''));
const menuFile = expand(await ask('menu', 'Menú en JSON (vacío = menú de ejemplo; formato en scripts/menu-ejemplo.json)', ''));
const fotosDir = expand(await ask('fotos', 'Carpeta con las fotos de los productos (vacío = junto al menú)', ''));
const portada = await ask('portada', 'Foto de portada del inicio (vacío = la del menú o una de muestra)', '');
const lema = await ask('lema', 'Lema del inicio', 'Sabor que se queda');
const lemaScript = await ask('lema-script', 'Final del lema en letra manuscrita', 'contigo');
const descripcion = await ask('descripcion', 'Frase bajo el lema', `Lo mejor de nuestra ${tipo}.`);
const asistente = await ask('asistente', 'Nombre del asistente de IA', 'Sona');
const puerto = Number(await ask('puerto', 'Puerto del servidor', '5190')) || 5190;
rl?.close();

if (existsSync(carpeta) && readdirSync(carpeta).length) fail(`La carpeta ${carpeta} ya existe y no está vacía. Elija otra con --carpeta.`);
mkdirSync(carpeta, { recursive: true });

// 1) Código común (el mismo diseño y funcionamiento)
for (const f of CODE) {
  const src = join(ROOT, f);
  if (!existsSync(src)) continue;
  mkdirSync(dirname(join(carpeta, f)), { recursive: true });
  cpSync(src, join(carpeta, f));
}

// El paquete de la copia lleva su propio nombre y no incluye este comando (vive en la web original)
const pkgPath = join(carpeta, 'package.json');
const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
pkg.name = slug;
delete pkg.scripts['nuevo-restaurante'];
writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n');

// 2) Marca: colores
const pal = palette(color);
writeFileSync(join(carpeta, 'css/marca.css'), `/* Marca de ${nombre}: letra y color principal de la web.
   Generado por \`npm run nuevo-restaurante\`; el resto del estilo es común a todos. */
:root {
  --font: '${fuente}', system-ui, -apple-system, 'Segoe UI', sans-serif;
  --accent: ${pal.accent};
  --accent-rgb: ${pal.rgb};
  --accent-soft: ${pal.soft};
  --accent-hi: ${pal.hi};
  --accent-lo: ${pal.lo};
  --accent-ink: ${pal.ink};
}
`);

// 3) Marca: logos
mkdirSync(join(carpeta, 'assets'), { recursive: true });
const logoFiles = logos(logoFile, nombre, pal.accent);
// Versiones propias opcionales: para impresión (fondo blanco) y el ícono cuadrado
for (const [opt, file] of [['logo-negro', 'logo-negro.svg'], ['icono', 'logo-cuadrado.svg']]) {
  const p = expand(args[opt] === true ? '' : args[opt]);
  if (!p) continue;
  if (!existsSync(p)) fail(`No encontré --${opt}: ${p}`);
  const ext = extname(p).toLowerCase();
  if (ext === '.svg') logoFiles[file] = readFileSync(p, 'utf8');
  else if (MIME[ext]) { const buf = readFileSync(p); const { w, h } = imageSize(buf, ext); logoFiles[file] = wrap(`data:${MIME[ext]};base64,${buf.toString('base64')}`, w, h); }
  else fail(`--${opt} debe ser SVG, PNG o JPG.`);
}
for (const [file, content] of Object.entries(logoFiles)) writeFileSync(join(carpeta, 'assets', file), content);

// 4) Carta y fotos
const { menu, copied, missing } = buildMenu(menuFile, fotosDir, portada ? expand(portada) : '', carpeta);
writeFileSync(join(carpeta, 'js/menu-data.js'), `// Carta de ${nombre}. Generada por \`npm run nuevo-restaurante\`; se edita desde el panel (Menú).
// \`img\` es una ruta dentro del sitio (assets/platos/…), un enlace o el identificador de una foto de Unsplash.
window.CASONA_MENU = ${JSON.stringify(menu, null, 2)};
`);

// 5) Datos del restaurante
const pin = String(randomInt(100000, 1000000));
const q = v => JSON.stringify(v);
writeFileSync(join(carpeta, 'js/config.js'), `// Configuración general de ${nombre} (lo que cambia de un restaurante a otro).
// Generada por \`npm run nuevo-restaurante\`; el diseño y el código de la web son comunes a todos.
window.CASONA_CONFIG = {
  nombre: ${q(nombre)},
  // Para los textos del menú y para el asistente
  ciudad: ${q(ciudad)},
  region: ${q(region)},
  tipo: ${q(tipo)},
  lema: ${q(lema)},
  lemaScript: ${q(lemaScript)},
  descripcion: ${q(descripcion)},
  // Nombre del asistente de IA (suscripción) e ícono entre palabras de la franja: 'casa' o 'estrella'
  asistente: ${q(asistente)},
  marquesinaIcono: 'estrella',
  // Número que recibe los pedidos: código de país + número, sin "+" ni espacios.
  whatsapp: ${q(whatsapp)},
  // PIN del panel de administración (el servidor también lo exige).
  adminPin: ${q(pin)},
  // Plan con IA: muestra el asistente si la suscripción está activa y hay proveedor configurado.
  planIA: true,
  direccion: ${q([ciudad, region].filter(Boolean).join(' · '))},
  horario: 'Lunes a domingo · 12:00 m. – 10:00 p.m.',
  instagram: ${q(slug.replace(/-/g, ''))}
};
`);

// 6) Textos fijos del HTML con el nombre nuevo (los demás los pone config.js al cargar)
for (const f of ['index.html', 'admin.html']) {
  const p = join(carpeta, f);
  writeFileSync(p, readFileSync(p, 'utf8')
    .replaceAll('Casona Chitagá', xml(nombre))
    // La letra de la marca se carga en lugar de Outfit (mismos pesos)
    .replace('family=Outfit:wght@300;400;500;600;700;800', `family=${fuente.replace(/ /g, '+')}:wght@300;400;500;600;700;800`));
}
writeFileSync(join(carpeta, '.env'), `# Servidor de ${nombre}\nPORT=${puerto}\n`, { mode: 0o600 });
writeFileSync(join(carpeta, 'README.md'), `# ${nombre} · Menú digital con QR

Web creada con \`npm run nuevo-restaurante\` a partir de Casona Chitagá: mismo diseño, marca propia.

\`\`\`bash
npm install
npm start
\`\`\`

- Menú: http://localhost:${puerto}/?mesa=1
- Panel: http://localhost:${puerto}/admin.html (PIN en \`js/config.js\`)

Marca de este restaurante: \`js/config.js\` (datos y textos), \`js/menu-data.js\` (carta), \`css/marca.css\` (color), \`assets/logo*.svg\` (logos) y \`assets/platos/\` (fotos).
Para activar ${asistente}: \`npm run sona -- clave\` y \`npm run sona -- activar\`.
`);

console.log(`\n✓ ${nombre} creado en ${carpeta}`);
console.log(`  · Letra ${fuente} · Color ${pal.accent} · ${logoFile ? 'logo propio' : 'logotipo con el nombre (cambie assets/logo*.svg cuando tenga el logo)'}`);
console.log(`  · Carta: ${menu.categories.length} categorías y ${menu.items.length} productos${menuFile ? '' : ' de ejemplo'} · ${copied.length} fotos copiadas`);
if (missing.length) console.log(`  ! No encontré estas fotos (quedaron sin imagen): ${missing.join(', ')}`);
console.log(`  · PIN del panel: ${pin}`);
console.log(`\nPara arrancarlo:\n  cd ${carpeta}\n  npm install\n  npm start        → http://localhost:${puerto}\n`);
