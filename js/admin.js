(() => {
  'use strict';

  const CFG = window.CASONA_CONFIG;
  const Store = window.CasonaStore;
  const $ = (sel, el = document) => el.querySelector(sel);
  const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const cleanNum = v => String(v).trim().replace(/[^\w-]/g, '').slice(0, 6);
  const SESSION_KEY = 'casona.admin';
  const SLUG = CFG.nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'restaurante';
  const ASSISTANT = CFG.asistente || 'Sona';
  // Letra de la marca (css/marca.css → --font), para la tarjeta PNG del QR
  const BRAND_FONT = getComputedStyle(document.documentElement).getPropertyValue('--font').split(',')[0].trim() || 'Outfit';

  // Nombre del restaurante y del asistente en los textos fijos del panel
  document.title = `${CFG.nombre} · Administración`;
  $$('.login__logo, .side__brand img').forEach(img => { img.alt = CFG.nombre; });
  if (ASSISTANT !== 'Sona') {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) if (n.nodeValue.includes('Sona')) n.nodeValue = n.nodeValue.replace(/Sona/g, ASSISTANT);
  }
  // El PIN acompaña cada llamada al servidor, que lo vuelve a comprobar
  let adminPin = '';
  const fmt = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 });
  const money = n => fmt.format(n).replace(/\s/g, '');
  const photo = (id, w) => (/^(https?:|\/|\.|assets\/)/.test(id) ? id : `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=70`);
  const clean = (v, max) => String(v).trim().replace(/[<>]/g, '').slice(0, max);

  let tables = [];
  let settings = Store.getSettings();
  let zoneFilter = 'Todas';
  let query = '';

  // ---------- QR ----------
  const qrCache = new Map();
  function qrDataUrl(text, size = 480) {
    const key = `${size}|${text}`;
    if (!qrCache.has(key)) {
      const qr = new QRious({ value: text, size, level: 'H', background: '#ffffff', foreground: '#0a0a0a', padding: 0 });
      qrCache.set(key, qr.toDataURL('image/png'));
    }
    return qrCache.get(key);
  }
  const urlFor = t => Store.tableUrl(t, settings);

  // ---------- Acceso (solo demostración) ----------
  function showApp() {
    $('#login').hidden = true;
    $('#app').hidden = false;
    route();
  }

  $('#pinHint').textContent = CFG.adminPin;
  $('#loginForm').addEventListener('submit', e => {
    e.preventDefault();
    if ($('#pinInput').value === CFG.adminPin) {
      adminPin = $('#pinInput').value;
      try { sessionStorage.setItem(SESSION_KEY, adminPin); } catch { /* sin almacenamiento: solo esta visita */ }
      showApp();
    } else {
      const card = $('#loginForm');
      card.classList.remove('is-shake'); void card.offsetWidth; card.classList.add('is-shake');
      $('#pinInput').select();
      toast('PIN incorrecto');
    }
  });
  $('#logout').addEventListener('click', () => {
    try { sessionStorage.removeItem(SESSION_KEY); } catch { /* nada que limpiar */ }
    location.hash = '';
    location.reload();
  });

  // ---------- Navegación ----------
  function route() {
    const view = ({ '#ajustes': 'ajustes', '#menu': 'menu' })[location.hash] || 'mesas';
    ['mesas', 'menu', 'ajustes'].forEach(v => { $(`#view-${v}`).hidden = v !== view; });
    $$('[data-nav]').forEach(a => a.classList.toggle('is-active', a.dataset.nav === view));
    if (view === 'ajustes') { fillSettings(); loadAiSettings(); }
    else if (view === 'menu') renderMenu();
    else render();
    scrollTo(0, 0);
  }
  addEventListener('hashchange', route);

  // ---------- Render de mesas ----------
  const zones = () => [...new Set(tables.map(t => t.zona).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));

  function render() {
    tables = Store.getTables();

    const host = (() => { try { return new URL(urlFor({ numero: '1' })).hostname; } catch { return ''; } })();
    const isLocal = /^(localhost|127\.|0\.0\.0\.0|\[::1\])/.test(host) || location.protocol === 'file:';
    $('#localWarn').hidden = !isLocal;
    $('#warnHost').textContent = location.protocol === 'file:' ? 'un archivo local' : host;

    const capacity = tables.reduce((n, t) => n + (Number(t.capacidad) || 0), 0);
    $('#stats').innerHTML = [
      ['Mesas', tables.length],
      ['Zonas', zones().length],
      ['Puestos', capacity],
      ['QR activos', tables.length]
    ].map(([label, value], i) => `<div class="stat" style="--d:${i}"><p class="stat__label">${label}</p><p class="stat__value">${value}</p></div>`).join('');

    const allZones = ['Todas', ...zones()];
    if (!allZones.includes(zoneFilter)) zoneFilter = 'Todas';
    $('#filters').innerHTML = allZones.map(z => {
      const count = z === 'Todas' ? tables.length : tables.filter(t => t.zona === z).length;
      return `<button class="filter ${z === zoneFilter ? 'is-active' : ''}" role="tab" aria-selected="${z === zoneFilter}" data-zone="${esc(z)}">${esc(z)}<small>${count}</small></button>`;
    }).join('');
    $('#zonesList').innerHTML = zones().map(z => `<option value="${esc(z)}">`).join('');

    const list = visibleTables();
    $('#emptyTables').hidden = list.length > 0;
    $('#grid').innerHTML = list.map((t, i) => `
      <article class="tcard" style="--d:${Math.min(i, 12)}" data-id="${t.id}">
        <div class="tcard__top">
          <div><span class="tcard__label">Mesa</span><strong class="tcard__num">${esc(t.numero)}</strong></div>
          ${t.zona ? `<span class="chip">${esc(t.zona)}</span>` : ''}
        </div>
        <button class="tcard__qr" data-action="open" aria-label="Abrir el menú de la mesa ${esc(t.numero)}">
          <img src="${qrDataUrl(urlFor(t))}" alt="Código QR de la mesa ${esc(t.numero)}" loading="lazy">
          <span class="tcard__qr-logo" aria-hidden="true"></span>
        </button>
        <div class="tcard__meta">
          <span>${ICON('users')} ${Number(t.capacidad) || '–'} personas</span>
        </div>
        <div class="tcard__actions">
          <button class="act" data-action="download" data-tip="Descargar PNG" aria-label="Descargar QR">${ICON('download')}</button>
          <button class="act" data-action="print" data-tip="Imprimir" aria-label="Imprimir QR">${ICON('printer')}</button>
          <button class="act" data-action="copy" data-tip="Copiar enlace" aria-label="Copiar enlace">${ICON('link')}</button>
          <button class="act" data-action="open" data-tip="Probar" aria-label="Abrir menú">${ICON('external')}</button>
          <button class="act" data-action="edit" data-tip="Editar" aria-label="Editar mesa">${ICON('edit')}</button>
          <button class="act act--danger" data-action="delete" data-tip="Eliminar" aria-label="Eliminar mesa">${ICON('trash')}</button>
        </div>
      </article>`).join('');
  }

  function visibleTables() {
    const q = query.toLowerCase();
    return tables.filter(t =>
      (zoneFilter === 'Todas' || t.zona === zoneFilter) &&
      (!q || t.numero.toLowerCase().includes(q) || (t.zona || '').toLowerCase().includes(q)));
  }

  $('#filters').addEventListener('click', e => {
    const b = e.target.closest('[data-zone]');
    if (!b) return;
    zoneFilter = b.dataset.zone;
    render();
  });
  $('#tableSearch').addEventListener('input', e => { query = e.target.value.trim(); render(); });

  $('#grid').addEventListener('click', e => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const t = tables.find(x => x.id === btn.closest('.tcard').dataset.id);
    if (!t) return;
    ({
      download: () => downloadCard(t),
      print: () => printTables([t]),
      copy: () => copyLink(t),
      open: () => window.open(urlFor(t), '_blank', 'noopener'),
      edit: () => openTableForm(t),
      delete: () => confirmDelete(t)
    })[btn.dataset.action]?.();
  });

  $('#addBtn').addEventListener('click', () => openTableForm());
  $('[data-action="add"]').addEventListener('click', () => openTableForm());
  $('#bulkBtn').addEventListener('click', openBulk);
  $('#printAllBtn').addEventListener('click', () => {
    const list = visibleTables();
    if (!list.length) return toast('No hay mesas para imprimir');
    printTables(list);
  });

  // ---------- Modales ----------
  const overlay = $('#overlay');
  let openSheetEl = null;

  function openSheet(sheet) {
    openSheetEl?.classList.remove('is-open');
    openSheetEl = sheet;
    sheet.classList.add('is-open');
    overlay.classList.add('is-open');
    document.documentElement.classList.add('is-locked');
  }
  function closeSheet() {
    if (!openSheetEl) return;
    if (openSheetEl.id === 'itemSheet') stopDictation();
    openSheetEl.classList.remove('is-open');
    overlay.classList.remove('is-open');
    document.documentElement.classList.remove('is-locked');
    openSheetEl = null;
  }
  overlay.addEventListener('click', closeSheet);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });
  $$('[data-close]').forEach(b => b.addEventListener('click', closeSheet));

  // Formulario de mesa (crear / editar)
  let editing = null;

  function openTableForm(t = null) {
    editing = t;
    const next = String(tables.reduce((m, x) => Math.max(m, parseInt(x.numero, 10) || 0), 0) + 1);
    $('#tableSheetTitle').textContent = t ? `Editar mesa ${t.numero}` : 'Nueva mesa';
    $('#tableSubmit').textContent = t ? 'Guardar cambios' : 'Crear mesa';
    $('#fNumero').value = t ? t.numero : next;
    $('#fZona').value = t ? t.zona : (zoneFilter !== 'Todas' ? zoneFilter : '');
    $('#fCapacidad').value = t ? t.capacidad : 4;
    setFieldError('');
    paintLivePreview();
    openSheet($('#tableSheet'));
    setTimeout(() => $('#fNumero').focus(), 80);
  }

  function setFieldError(msg) {
    $('#fNumeroError').textContent = msg;
    $('#fNumero').classList.toggle('is-error', Boolean(msg));
  }

  function paintLivePreview() {
    const numero = cleanNum($('#fNumero').value) || '?';
    const zona = $('#fZona').value.trim();
    $('#liveNum').textContent = numero;
    $('#liveZone').textContent = zona || 'Sin zona';
    $('#livePreview').src = qrDataUrl(urlFor({ numero, zona }), 240);
  }
  ['#fNumero', '#fZona'].forEach(s => $(s).addEventListener('input', () => { setFieldError(''); paintLivePreview(); }));

  $('#tableForm').addEventListener('submit', e => {
    e.preventDefault();
    const numero = cleanNum($('#fNumero').value);
    const zona = $('#fZona').value.trim().replace(/[<>]/g, '');
    const capacidad = Math.max(1, Math.min(30, parseInt($('#fCapacidad').value, 10) || 1));
    if (!numero) return setFieldError('Escribe un número para la mesa (letras, números o guion).');
    if (tables.some(t => t.numero.toLowerCase() === numero.toLowerCase() && t.id !== editing?.id)) {
      return setFieldError(`Ya existe la mesa ${numero}.`);
    }
    if (editing) {
      tables = tables.map(t => (t.id === editing.id ? { ...t, numero, zona, capacidad } : t));
      toast(`Mesa ${numero} actualizada`);
    } else {
      tables.push({ id: Store.uid(), numero, zona, capacidad });
      toast(`Mesa ${numero} creada`);
    }
    Store.saveTables(tables);
    closeSheet();
    render();
  });

  // Crear varias
  function openBulk() {
    const next = tables.reduce((m, x) => Math.max(m, parseInt(x.numero, 10) || 0), 0) + 1;
    $('#bFrom').value = next;
    $('#bTo').value = next + 3;
    $('#bZona').value = zoneFilter !== 'Todas' ? zoneFilter : '';
    paintBulkInfo();
    openSheet($('#bulkSheet'));
  }
  function bulkRange() {
    const a = parseInt($('#bFrom').value, 10);
    const b = parseInt($('#bTo').value, 10);
    if (!(a > 0) || !(b > 0)) return [];
    const [from, to] = a <= b ? [a, b] : [b, a];
    return Array.from({ length: Math.min(to - from + 1, 100) }, (_, i) => String(from + i));
  }
  function paintBulkInfo() {
    const nums = bulkRange();
    const existing = nums.filter(n => tables.some(t => t.numero === n));
    const fresh = nums.length - existing.length;
    $('#bulkInfo').textContent = nums.length
      ? `Se crearán ${fresh} mesa${fresh === 1 ? '' : 's'}${existing.length ? ` (se omiten ${existing.length} que ya existen)` : ''}.`
      : 'Indica un rango válido.';
  }
  ['#bFrom', '#bTo'].forEach(s => $(s).addEventListener('input', paintBulkInfo));
  $('#bulkForm').addEventListener('submit', e => {
    e.preventDefault();
    const zona = $('#bZona').value.trim().replace(/[<>]/g, '');
    const capacidad = Math.max(1, Math.min(30, parseInt($('#bCapacidad').value, 10) || 1));
    const fresh = bulkRange().filter(n => !tables.some(t => t.numero === n));
    if (!fresh.length) return toast('No hay mesas nuevas en ese rango');
    tables.push(...fresh.map(numero => ({ id: Store.uid(), numero, zona, capacidad })));
    Store.saveTables(tables);
    closeSheet();
    render();
    toast(`${fresh.length} mesas creadas`);
  });

  // Confirmación (eliminar mesas, productos y categorías)
  let pendingConfirm = null;
  function askConfirm(title, text, onOk) {
    pendingConfirm = onOk;
    $('#confirmTitle').textContent = title;
    $('#confirmText').textContent = text;
    openSheet($('#confirmSheet'));
  }
  $('#confirmOk').addEventListener('click', () => {
    const fn = pendingConfirm;
    pendingConfirm = null;
    closeSheet();
    fn?.();
  });

  function confirmDelete(t) {
    askConfirm(`¿Eliminar la mesa ${t.numero}?`,
      'El código QR impreso de esta mesa seguirá abriendo el menú, pero la mesa ya no aparecerá en el panel. Puedes volver a crearla con el mismo número.',
      () => {
        tables = tables.filter(x => x.id !== t.id);
        Store.saveTables(tables);
        toast(`Mesa ${t.numero} eliminada`);
        render();
      });
  }

  // ---------- Menú disponible ----------
  let menu = Store.getMenu();
  let catFilter = 'Todas';
  let menuQuery = '';
  const SOLD_OUT = 'Agotados';
  const isOn = i => i.available !== false;
  const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const saveMenu = () => Store.saveMenu(menu);
  const catName = id => menu.categories.find(c => c.id === id)?.name || 'Sin categoría';

  function renderMenu() {
    menu = Store.getMenu();
    const { items, categories } = menu;
    const off = items.filter(i => !isOn(i)).length;

    $('#menuStats').innerHTML = [
      ['Productos', items.length],
      ['Disponibles', items.length - off],
      ['Agotados', off],
      ['Categorías', categories.length]
    ].map(([label, value], i) => `<div class="stat" style="--d:${i}"><p class="stat__label">${label}</p><p class="stat__value">${value}</p></div>`).join('');

    const filters = ['Todas', ...categories.map(c => c.id), SOLD_OUT];
    if (!filters.includes(catFilter)) catFilter = 'Todas';
    $('#menuFilters').innerHTML = filters.map(f => {
      const label = f === 'Todas' || f === SOLD_OUT ? f : catName(f);
      const count = f === 'Todas' ? items.length : f === SOLD_OUT ? off : items.filter(i => i.cat === f).length;
      return `<button class="filter ${f === catFilter ? 'is-active' : ''}" role="tab" aria-selected="${f === catFilter}" data-mcat="${esc(f)}">${esc(label)}<small>${count}</small></button>`;
    }).join('');

    const q = norm(menuQuery);
    const filtering = Boolean(q) || catFilter === SOLD_OUT;
    const match = i => (catFilter !== SOLD_OUT || !isOn(i)) &&
      (!q || norm(`${i.name} ${i.desc} ${i.tags.join(' ')}`).includes(q));
    const cats = catFilter === 'Todas' || catFilter === SOLD_OUT ? categories : categories.filter(c => c.id === catFilter);

    const sections = cats.map(cat => ({ cat, list: items.filter(i => i.cat === cat.id && match(i)) }))
      .filter(s => s.list.length || !filtering);

    $('#emptyMenu').hidden = sections.length > 0;
    $('#emptyMenuTitle').textContent = catFilter === SOLD_OUT && !q ? 'Nada agotado' : 'No hay productos aquí';
    $('#emptyMenuText').textContent = catFilter === SOLD_OUT && !q ? 'Todo el menú está disponible para pedir.'
      : categories.length ? 'Prueba con otra búsqueda o categoría.' : 'Crea una categoría y agrega sus productos.';

    $('#menuList').innerHTML = sections.map(({ cat, list }, ci) => {
      const all = items.filter(i => i.cat === cat.id);
      const idx = categories.indexOf(cat);
      return `
      <section class="mcat" style="--d:${Math.min(ci, 8)}" data-cat="${esc(cat.id)}">
        <header class="mcat__head">
          <div class="mcat__info">
            <h2 class="mcat__title">${esc(cat.name)}</h2>
            <p class="mcat__count">${all.filter(isOn).length} de ${all.length} disponibles</p>
          </div>
          <div class="mcat__actions">
            <button class="act" data-action="cat-up" data-tip="Subir" aria-label="Subir categoría" ${idx === 0 ? 'disabled' : ''}>${ICON('arrowUp')}</button>
            <button class="act" data-action="cat-down" data-tip="Bajar" aria-label="Bajar categoría" ${idx === categories.length - 1 ? 'disabled' : ''}>${ICON('arrowDown')}</button>
            <button class="act" data-action="cat-add" data-tip="Agregar producto" aria-label="Agregar producto a ${esc(cat.name)}">${ICON('plus')}</button>
            <button class="act" data-action="cat-edit" data-tip="Editar" aria-label="Editar categoría">${ICON('edit')}</button>
            <button class="act act--danger" data-action="cat-delete" data-tip="Eliminar" aria-label="Eliminar categoría">${ICON('trash')}</button>
          </div>
        </header>
        ${list.length ? `<div class="mrows">${list.map(item => `
          <article class="mrow ${isOn(item) ? '' : 'is-off'}" data-item="${esc(item.id)}">
            <div class="mrow__img ${item.img ? '' : 'is-empty'}">${item.img ? `<img src="${esc(photo(item.img, 160))}" alt="" loading="lazy">` : ''}</div>
            <div class="mrow__body">
              <p class="mrow__name">${esc(item.name)}${item.featured ? ` <span class="mrow__star" title="En Favoritos">${ICON('star')}</span>` : ''}</p>
              <p class="mrow__meta"><strong>${money(item.price)}</strong>${isOn(item) ? '' : '<span class="chip chip--off">Agotado</span>'}</p>
            </div>
            <label class="switch" title="${isOn(item) ? 'Disponible' : 'Agotado'}">
              <input type="checkbox" data-toggle ${isOn(item) ? 'checked' : ''} aria-label="${esc(item.name)} disponible">
              <span class="switch__track"></span>
            </label>
            <div class="mrow__actions">
              <button class="act" data-action="item-edit" data-tip="Editar" aria-label="Editar ${esc(item.name)}">${ICON('edit')}</button>
              <button class="act act--danger" data-action="item-delete" data-tip="Eliminar" aria-label="Eliminar ${esc(item.name)}">${ICON('trash')}</button>
            </div>
          </article>`).join('')}</div>`
        : `<p class="mcat__empty">Sin productos todavía. <button class="link" data-action="cat-add">Agregar uno</button></p>`}
      </section>`;
    }).join('');
  }

  $('#menuFilters').addEventListener('click', e => {
    const b = e.target.closest('[data-mcat]');
    if (!b) return;
    catFilter = b.dataset.mcat;
    renderMenu();
  });
  $('#menuSearch').addEventListener('input', e => { menuQuery = e.target.value.trim(); renderMenu(); });

  // Disponible / agotado con un toque
  $('#menuList').addEventListener('change', e => {
    if (!e.target.matches('[data-toggle]')) return;
    const item = menu.items.find(i => i.id === e.target.closest('[data-item]').dataset.item);
    if (!item) return;
    item.available = e.target.checked;
    saveMenu();
    renderMenu();
    toast(`${item.name}: ${item.available ? 'disponible' : 'agotado'}`);
  });

  $('#menuList').addEventListener('click', e => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const cat = menu.categories.find(c => c.id === btn.closest('[data-cat]')?.dataset.cat);
    const item = menu.items.find(i => i.id === btn.closest('[data-item]')?.dataset.item);
    ({
      'cat-up': () => moveCategory(cat, -1),
      'cat-down': () => moveCategory(cat, 1),
      'cat-add': () => openItemForm(null, cat?.id),
      'cat-edit': () => openCatForm(cat),
      'cat-delete': () => confirmDeleteCat(cat),
      'item-edit': () => openItemForm(item),
      'item-delete': () => confirmDeleteItem(item)
    })[btn.dataset.action]?.();
  });

  $('#addItemBtn').addEventListener('click', () => {
    if (!menu.categories.length) { toast('Primero crea una categoría'); return openCatForm(); }
    openItemForm(null, menu.categories.some(c => c.id === catFilter) ? catFilter : undefined);
  });
  $('#addCatBtn').addEventListener('click', () => openCatForm());
  $('#allOnBtn').addEventListener('click', () => {
    const off = menu.items.filter(i => !isOn(i));
    if (!off.length) return toast('Todo el menú ya está disponible');
    off.forEach(i => { i.available = true; });
    saveMenu();
    renderMenu();
    toast(`${off.length} producto${off.length === 1 ? '' : 's'} disponible${off.length === 1 ? '' : 's'} de nuevo`);
  });

  function moveCategory(cat, dir) {
    const list = menu.categories;
    const i = list.indexOf(cat);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    saveMenu();
    renderMenu();
  }

  // Formulario de producto
  let editingItem = null;

  // Ejemplos y ayudas del formulario según la categoría elegida
  function paintItemHints() {
    const cat = menu.categories.find(c => c.id === $('#iCat').value);
    const h = Store.hintsFor(cat?.name);
    $('#iName').placeholder = h.name;
    $('#iDesc').placeholder = h.desc;
    $('#iTags').placeholder = h.tags;
    $('#aiText').placeholder = h.ai;
  }
  $('#iCat').addEventListener('change', paintItemHints);

  function openItemForm(item = null, catId) {
    editingItem = item;
    $('#itemSheetTitle').textContent = item ? 'Editar producto' : 'Nuevo producto';
    $('#itemSubmit').textContent = item ? 'Guardar cambios' : 'Crear producto';
    $('#iCat').innerHTML = menu.categories.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
    $('#iCat').value = item ? item.cat : (catId || menu.categories[0]?.id || '');
    $('#iName').value = item ? item.name : '';
    $('#iPrice').value = item ? item.price : '';
    $('#iDesc').value = item ? item.desc : '';
    $('#iImg').value = item ? item.img : '';
    $('#iTags').value = item ? item.tags.join(', ') : '';
    $('#iFeatured').checked = item ? item.featured : false;
    $('#iAvailable').checked = item ? isOn(item) : true;
    setItemError('');
    $('#iPrice').classList.remove('is-error');
    paintPhoto();
    paintItemHints();
    resetAi(!item);
    $('#iGenPhoto').hidden = !ai.info?.img?.enabled;
    $('#iGenPhoto span').textContent = item?.img ? 'Generar otra foto' : 'Generar foto con IA';
    $('#iImgHint').textContent = 'Enlace de la imagen o ruta dentro del sitio.';
    delete $('#iImgHint').dataset.kind;
    openSheet($('#itemSheet'));
    setTimeout(() => (ai.enabled && !item ? $('#aiText') : $('#iName')).focus(), 80);
  }

  function setItemError(msg) {
    $('#iNameError').textContent = msg;
    $('#iName').classList.toggle('is-error', Boolean(msg));
  }

  function paintPhoto() {
    const src = $('#iImg').value.trim();
    const thumb = $('#iPhotoThumb');
    thumb.classList.toggle('is-empty', !src);
    thumb.classList.remove('is-broken');
    if (src) $('#iPhotoImg').src = photo(src, 160);
    else $('#iPhotoImg').removeAttribute('src');
  }
  $('#iImg').addEventListener('input', paintPhoto);
  $('#iPhotoImg').addEventListener('error', () => { if ($('#iImg').value.trim()) $('#iPhotoThumb').classList.add('is-broken'); });
  $('#iName').addEventListener('input', () => setItemError(''));

  $('#itemForm').addEventListener('submit', e => {
    e.preventDefault();
    const name = clean($('#iName').value, 40);
    const price = Math.round(Number($('#iPrice').value));
    if (!name) return setItemError('Escribe el nombre del producto.');
    if (menu.items.some(i => i.name.toLowerCase() === name.toLowerCase() && i.id !== editingItem?.id)) {
      return setItemError(`Ya existe un producto llamado “${name}”.`);
    }
    if (!(price > 0)) { $('#iPrice').classList.add('is-error'); return toast('Escribe un precio válido'); }
    const data = {
      name,
      price,
      cat: $('#iCat').value,
      desc: clean($('#iDesc').value, 160),
      img: $('#iImg').value.trim().replace(/[<>"']/g, '').slice(0, 300),
      tags: $('#iTags').value.split(',').map(t => clean(t, 20)).filter(Boolean).slice(0, 4),
      featured: $('#iFeatured').checked,
      available: $('#iAvailable').checked
    };
    if (editingItem) {
      Object.assign(editingItem, data);
      toast(`${name} actualizado`);
    } else {
      menu.items.push({ id: Store.uid(), ...data });
      toast(`${name} agregado al menú`);
    }
    saveMenu();
    closeSheet();
    renderMenu();
  });

  // ---------- Asistente de IA (plan con IA) ----------
  // El servidor decide el proveedor (Claude, Ollama, OpenAI…); aquí solo se envía el texto.
  const ai = { enabled: false, busy: false, info: null };
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  let recognition = null;

  async function api(path, body) {
    const res = await fetch(path, {
      method: body ? 'POST' : 'GET',
      headers: { 'X-Admin-Pin': adminPin, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store'
    }).catch(() => { throw new Error('No hay conexión con el servidor.'); });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || (res.status === 404 ? 'Abre el panel desde el servidor (npm start) para usar la IA.' : 'Error del servidor.'));
    return data;
  }

  async function loadAi() {
    if (!CFG.planIA) { ai.info = { problem: 'El plan actual no incluye IA.' }; return; }
    try {
      const res = await fetch('api/ia/estado', { cache: 'no-store' });
      ai.info = res.ok ? await res.json() : { problem: 'El servidor no tiene el asistente de IA.' };
    } catch {
      ai.info = { problem: 'Abre el panel desde el servidor (npm start) para usar la IA.' };
    }
    // Sin suscripción de Sona vigente, “Crear con IA” no aparece (el formulario sigue a mano)
    ai.enabled = Boolean(ai.info.enabled && ai.info.sona);
    if (ai.info.img) ai.info.img.enabled = Boolean(ai.info.img.enabled && ai.info.sona);
    if (ai.info.stt) ai.info.stt.enabled = Boolean(ai.info.stt.enabled && ai.info.sona);
    $('#aiBy').textContent = ai.enabled ? `${ai.info.label} · ${ai.info.model}` : '';
    $('#aiMic').hidden = !dictationAvailable();
    paintAiInfo();
  }

  function paintAiInfo() {
    const el = $('#aiInfo');
    if (!ai.info) return;
    el.innerHTML = ai.enabled
      ? `<span class="ai-dot"></span> Activo con <strong>${esc(ai.info.label)}</strong> · <code>${esc(ai.info.model)}</code>${ai.info.local ? ' (en este equipo, sin costo por uso)' : ''}`
      : `<span class="ai-dot ai-dot--off"></span> ${esc(ai.info.problem || 'No disponible.')}`;
  }

  function resetAi(show) {
    stopDictation();
    $('#aiBox').hidden = !(ai.enabled && show);
    $('#aiText').value = '';
    $('#aiMic').hidden = !dictationAvailable();
    setAiStatus(dictationAvailable() ? 'Escribe o dicta el producto y la IA llena el formulario.' : 'Escribe el producto y la IA llena el formulario.');
  }

  function setAiStatus(msg, kind = '') {
    const el = $('#aiStatus');
    el.textContent = msg;
    el.dataset.kind = kind;
  }

  function setAiBusy(busy) {
    ai.busy = busy;
    $('#aiBox').classList.toggle('is-busy', busy);
    $('#aiGo').disabled = busy;
    $('#aiText').readOnly = busy;
  }

  async function runAi() {
    const texto = $('#aiText').value.trim();
    if (ai.busy) return;
    if (!texto) { $('#aiText').focus(); return setAiStatus('Primero describe el producto.', 'error'); }
    stopDictation();
    setAiBusy(true);
    setAiStatus('La IA está llenando el formulario…');
    try {
      const etiquetas = [...new Set(menu.items.flatMap(i => i.tags))];
      const data = await api('api/ia/producto', { texto, etiquetas, categorias: menu.categories.map(c => ({ id: c.id, name: c.name })) });
      fillFromAi(data.product);
      const secs = data.ms ? ` en ${(data.ms / 1000).toFixed(1)} s` : '';
      setAiStatus(data.product.price ? `Listo${secs}. Revisa los datos y guarda.` : `Listo${secs}. Falta el precio: escríbelo abajo.`, 'ok');
      if (!data.product.price) $('#iPrice').focus();
      const img = ai.info?.img;
      if (img?.enabled && img.auto && !$('#iImg').value.trim()) generatePhoto();
    } catch (err) {
      setAiStatus(err.message, 'error');
    } finally {
      setAiBusy(false);
    }
  }

  // ---------- Foto del plato con IA ----------
  let photoBusy = false;

  function setPhotoBusy(busy, msg = '') {
    photoBusy = busy;
    if (busy) delete $('#iImgHint').dataset.kind;
    $('#iPhotoThumb').classList.toggle('is-busy', busy);
    $('#iGenPhoto').disabled = busy;
    $('#itemSubmit').disabled = busy; // la ruta de la foto aún no existe
    if (msg) $('#iImgHint').textContent = msg;
  }

  // Reduce a 800 px y WebP: menos peso para el menú del cliente y el servidor
  async function shrinkImage(dataUrl, max = 800) {
    const img = await loadImage(dataUrl);
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * scale);
    c.height = Math.round(img.naturalHeight * scale);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise(res => c.toBlob(res, 'image/webp', 0.82));
    return blob?.type === 'image/webp' ? blob : new Promise(res => c.toBlob(res, 'image/jpeg', 0.85));
  }

  async function generatePhoto() {
    if (photoBusy) return;
    const nombre = $('#iName').value.trim();
    if (!nombre) { $('#iName').focus(); return setItemError('Escribe el nombre para generar la foto.'); }
    const sheet = $('#itemSheet');
    setPhotoBusy(true, 'Generando la foto con IA…');
    try {
      const data = await api('api/ia/imagen', { nombre, descripcion: $('#iDesc').value.trim() });
      if (!sheet.classList.contains('is-open')) return; // se cerró el formulario mientras tanto
      const blob = await shrinkImage(data.dataUrl);
      const res = await fetch('api/ia/imagen/guardar', { method: 'POST', headers: { 'X-Admin-Pin': adminPin, 'Content-Type': blob.type }, body: blob });
      const saved = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(saved.error || 'No se pudo guardar la foto.');
      $('#iImg').value = saved.path;
      paintPhoto();
      const cost = data.cost != null ? ` · costo US$${data.cost.toFixed(3)}` : '';
      $('#iImgHint').textContent = `Foto generada en ${(data.ms / 1000).toFixed(1)} s (${Math.round(saved.bytes / 1024)} KB)${cost}. Puedes generar otra.`;
      $('#iGenPhoto span').textContent = 'Generar otra foto';
    } catch (err) {
      $('#iImgHint').textContent = err.message;
      $('#iImgHint').dataset.kind = 'error';
    } finally {
      setPhotoBusy(false);
    }
  }

  $('#iGenPhoto').addEventListener('click', generatePhoto);

  function fillFromAi(p) {
    $('#iName').value = p.name;
    if (menu.categories.some(c => c.id === p.cat)) $('#iCat').value = p.cat;
    $('#iPrice').value = p.price || '';
    $('#iDesc').value = p.desc;
    $('#iTags').value = p.tags.join(', ');
    $('#iFeatured').checked = p.featured;
    setItemError('');
    $('#iPrice').classList.remove('is-error');
    ['#iName', '#iCat', '#iPrice', '#iDesc', '#iTags'].forEach((sel, i) => {
      const el = $(sel);
      el.classList.remove('is-filled'); void el.offsetWidth;
      el.style.setProperty('--d', i);
      el.classList.add('is-filled');
    });
  }

  // ---------- Dictado por voz ----------
  // 1) El reconocimiento del navegador (gratis, inmediato) en Chrome, Edge y Safari.
  // 2) Si el navegador no puede (Firefox, Brave, Chromium, apps de escritorio) o así se configuró,
  //    se graba el audio y el servidor lo transcribe con el proveedor elegido en Ajustes.
  const BROKEN_KEY = 'casona.dictado.navegador';
  let browserSpeechBroken = (() => { try { return sessionStorage.getItem(BROKEN_KEY) === 'no'; } catch { return false; } })();
  let recorder = null;

  const sttInfo = () => ai.info?.stt || {};
  const canRecord = () => Boolean(sttInfo().enabled && navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
  const useBrowser = () => Boolean(Speech && !browserSpeechBroken && sttInfo().mode !== 'server');
  const dictationAvailable = () => useBrowser() || canRecord();
  const listening = () => Boolean(recognition || recorder);

  function paintMic(active) {
    $('#aiBox').classList.toggle('is-listening', active);
    $('#aiMic').innerHTML = ICON(active ? 'stop' : 'mic');
    $('#aiMic').setAttribute('aria-label', active ? 'Terminar dictado' : 'Dictar por voz');
  }

  function startDictation() {
    if (ai.busy || listening()) return;
    if (useBrowser()) return startBrowserDictation();
    if (canRecord()) return startRecording();
    setAiStatus('Este navegador no puede dictar. Usa Chrome o activa la transcripción en Ajustes.', 'error');
  }

  function startBrowserDictation() {
    recognition = new Speech();
    recognition.lang = 'es-CO';
    recognition.interimResults = true;
    recognition.continuous = true;
    const before = $('#aiText').value.trim();
    let finalText = '';
    recognition.onresult = e => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) finalText += e.results[i][0].transcript;
        else interim += e.results[i][0].transcript;
      }
      $('#aiText').value = [before, finalText + interim].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
    };
    recognition.onerror = e => {
      // "network" aparece en navegadores Chromium sin el servicio de voz de Google, aunque haya internet
      if (['network', 'service-not-allowed', 'language-not-supported'].includes(e.error)) {
        browserSpeechBroken = true;
        try { sessionStorage.setItem(BROKEN_KEY, 'no'); } catch { /* solo esta visita */ }
        recognition.fallback = true;
        return;
      }
      const msg = { 'not-allowed': 'Permite el uso del micrófono para dictar.', 'no-speech': 'No se escuchó nada. Intenta de nuevo.', 'audio-capture': 'No se encontró un micrófono.' }[e.error];
      if (msg) setAiStatus(msg, 'error');
    };
    recognition.onend = () => {
      const { autoRun, fallback } = recognition || {};
      recognition = null;
      paintMic(false);
      if (fallback) {
        $('#aiMic').hidden = !dictationAvailable();
        if (canRecord()) { setAiStatus('Este navegador no dicta por sí solo: grabando para transcribir en el servidor…'); startRecording(); }
        else setAiStatus('Este navegador no puede dictar. Usa Chrome, o en Ajustes activa la transcripción en el servidor.', 'error');
        return;
      }
      // Al terminar de hablar, la IA completa sola
      if (autoRun && $('#aiText').value.trim()) runAi();
    };
    recognition.autoRun = true;
    try { recognition.start(); } catch { recognition = null; return; }
    paintMic(true);
    setAiStatus('Escuchando… toca de nuevo para terminar.');
  }

  async function startRecording() {
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      return setAiStatus('Permite el uso del micrófono para dictar.', 'error');
    }
    const mimeType = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find(t => MediaRecorder.isTypeSupported(t)) || '';
    const rec = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    const chunks = [];
    const startedAt = Date.now();
    rec.autoRun = true;
    rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    const tick = setInterval(() => {
      const secs = Math.round((Date.now() - startedAt) / 1000);
      setAiStatus(`Grabando 0:${String(secs).padStart(2, '0')} · toca de nuevo para terminar.`);
      if (secs >= 59) stopDictation(true); // máximo un minuto
    }, 500);
    rec.onstop = () => {
      clearInterval(tick);
      stream.getTracks().forEach(t => t.stop());
      recorder = null;
      paintMic(false);
      if (!rec.autoRun) return; // cancelado (se cerró el formulario)
      const blob = new Blob(chunks, { type: rec.mimeType || mimeType || 'audio/webm' });
      if (blob.size < 2000 || Date.now() - startedAt < 700) return setAiStatus('La grabación fue muy corta. Intenta de nuevo.', 'error');
      uploadAudio(blob);
    };
    recorder = rec;
    rec.start(250);
    paintMic(true);
    setAiStatus('Grabando 0:00 · toca de nuevo para terminar.');
  }

  async function uploadAudio(blob) {
    setAiBusy(true);
    setAiStatus('Transcribiendo el audio…');
    try {
      const res = await fetch('api/ia/transcribir', {
        method: 'POST',
        headers: { 'X-Admin-Pin': adminPin, 'Content-Type': blob.type },
        body: blob
      }).catch(() => { throw new Error('No hay conexión con el servidor.'); });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'No se pudo transcribir el audio.');
      $('#aiText').value = [$('#aiText').value.trim(), data.text].filter(Boolean).join(' ');
    } catch (err) {
      setAiBusy(false);
      return setAiStatus(err.message, 'error');
    }
    setAiBusy(false);
    runAi();
  }

  function stopDictation(autoRun = false) {
    if (recognition) { recognition.autoRun = autoRun; recognition.stop(); }
    if (recorder && recorder.state !== 'inactive') { recorder.autoRun = autoRun; recorder.stop(); }
  }

  $('#aiMic').addEventListener('click', () => (listening() ? stopDictation(true) : startDictation()));
  $('#aiGo').addEventListener('click', runAi);
  $('#aiText').addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); runAi(); }
  });

  // ---------- Suscripción de Sona ----------
  const sonaDate = d => new Date(d + 'T12:00:00').toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' });
  function paintSona(sona = {}) {
    const el = $('#sonaStatus');
    const left = sona.vence ? Math.ceil((new Date(sona.vence + 'T23:59:59') - Date.now()) / 86400e3) : null;
    el.dataset.kind = sona.vigente ? (left !== null && left <= 5 ? 'warn' : 'ok') : 'off';
    el.innerHTML = sona.vigente
      ? `<span class="ai-dot"></span> Activa hasta el <strong>${esc(sonaDate(sona.vence))}</strong>${left !== null ? ` · ${left} día${left === 1 ? '' : 's'} restante${left === 1 ? '' : 's'}` : ''}`
      : `<span class="ai-dot ai-dot--off"></span> ${sona.activa ? `Venció el ${esc(sonaDate(sona.vence))}` : 'No activa'} · el asistente está apagado`;
  }
  try { $('#sonaKey').value = sessionStorage.getItem('casona.devkey') || ''; } catch { /* sin almacenamiento */ }
  $('#sonaPanel').addEventListener('click', async e => {
    const btn = e.target.closest('[data-sona]');
    if (!btn) return;
    const key = $('#sonaKey').value.trim();
    const msg = $('#sonaMsg');
    if (!key) { $('#sonaKey').focus(); msg.textContent = 'Escriba la clave de desarrollador.'; return; }
    btn.disabled = true;
    try {
      const res = await fetch('api/sona', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Admin-Pin': adminPin, 'X-Dev-Key': key }, body: JSON.stringify({ accion: btn.dataset.sona, valor: btn.dataset.dias }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'No se pudo actualizar la suscripción.');
      try { sessionStorage.setItem('casona.devkey', key); } catch { /* solo esta visita */ }
      msg.textContent = data.vigente ? `Listo: ${ASSISTANT} activa hasta el ${sonaDate(data.vence)}.` : `Listo: ${ASSISTANT} desactivada.`;
      await loadAiSettings();
      await loadAi();
    } catch (err) {
      msg.textContent = err.message;
    } finally {
      btn.disabled = false;
    }
  });

  // ---------- Ajustes de IA: proveedor, clave y modelo ----------
  let aiConfig = null;
  const aiCurrent = () => aiConfig?.providers.find(p => p.id === $('#aiProvider').value);

  async function loadAiSettings() {
    try {
      aiConfig = await api('api/ia/config');
    } catch (err) {
      $('#aiSettings').disabled = true;
      $('#aiInfo').innerHTML = `<span class="ai-dot ai-dot--off"></span> ${esc(err.message)}`;
      return;
    }
    $('#aiProvider').innerHTML = [...aiConfig.providers.map(p => `<option value="${esc(p.id)}">${esc(p.label)}</option>`), '<option value="off">Desactivado (plan sin IA)</option>'].join('');
    $('#aiProvider').value = aiConfig.provider;
    $('#aiSettings').disabled = false;
    $('#sttProvider').innerHTML = ['<option value="">No usar (solo el dictado del navegador)</option>', ...aiConfig.stt.providers.map(p => `<option value="${esc(p.id)}">${esc(p.label)}</option>`)].join('');
    $('#sttProvider').value = aiConfig.stt.provider;
    $('#sttMode').value = aiConfig.stt.mode;
    $('#imgProvider').innerHTML = ['<option value="">No generar fotos</option>', ...aiConfig.img.providers.map(p => `<option value="${esc(p.id)}">${esc(p.label)}</option>`)].join('');
    $('#imgProvider').value = aiConfig.img.provider;
    $('#imgAuto').checked = aiConfig.img.auto;
    $('#aiCliente').checked = aiConfig.cliente;
    paintSona(aiConfig.sona);
    // Sona se activa por suscripción (la controla el desarrollador): sin ella, la casilla queda bloqueada
    const sona = aiConfig.sona || {};
    const fecha = d => new Date(d + 'T12:00:00').toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' });
    $('#aiCliente').disabled = !sona.vigente;
    $('#sonaPlan').dataset.kind = sona.vigente ? 'ok' : 'off';
    $('#sonaPlan').textContent = sona.vigente
      ? `Suscripción de ${ASSISTANT} activa${sona.vence ? ` hasta el ${fecha(sona.vence)}` : ''}.`
      : sona.activa ? `La suscripción de ${ASSISTANT} venció el ${fecha(sona.vence)}. Contáctenos para renovarla.`
      : `${ASSISTANT} no está incluida en su plan. Contáctenos para activar la suscripción mensual.`;
    ai.info = aiConfig.status;
    paintAiInfo();
    paintAiProvider();
    paintStt();
    paintImg();
  }

  const sttCurrent = () => aiConfig?.stt.providers.find(p => p.id === $('#sttProvider').value);

  function paintStt() {
    const v = sttCurrent();
    $('#sttSection').hidden = !aiCurrent();
    ['#sttModeField', '#sttModelField', '#sttActions'].forEach(sel => { $(sel).hidden = !v; });
    $('#sttUrlField').hidden = !v?.local;
    $('#sttKeyField').hidden = !v || v.local;
    $('#sttTestResult').hidden = true;
    if (!v) return;
    $('#sttModel').value = v.model;
    $('#sttBaseURL').value = v.baseURL;
    $('#sttBaseURL').placeholder = v.defaultBaseURL;
    $('#sttKey').value = '';
    $('#sttKey').placeholder = v.key.hint ? `Guardada (termina en ${v.key.hint.slice(1)})` : 'Pega aquí tu clave';
    $('#sttKeyHint').textContent = v.key.saved ? `Es la misma clave de ${v.sharedKeyWith}; déjala vacía para conservarla.`
      : v.key.fromEnv ? 'Se está usando la clave del archivo .env del servidor.'
      : `Se guarda como la clave de ${v.sharedKeyWith}.`;
  }

  const sttDraft = () => {
    const v = sttCurrent();
    return v
      ? { provider: v.id, mode: $('#sttMode').value, model: $('#sttModel').value.trim(), baseURL: v.local ? $('#sttBaseURL').value.trim() : '', apiKey: v.local ? '' : $('#sttKey').value.trim() }
      : { provider: '', mode: 'auto' };
  };

  $('#sttProvider').addEventListener('change', paintStt);

  const imgCurrent = () => aiConfig?.img.providers.find(p => p.id === $('#imgProvider').value);

  function paintImg() {
    const m = imgCurrent();
    $('#imgSection').hidden = !aiCurrent();
    ['#imgModelField', '#imgAutoField', '#imgActions'].forEach(sel => { $(sel).hidden = !m; });
    $('#imgUrlField').hidden = !m?.editableURL;
    $('#imgKeyField').hidden = !m;
    $('#imgTestResult').hidden = true;
    if (!m) return;
    $('#imgModel').value = m.model;
    $('#imgModel').placeholder = m.editableURL ? 'Nombre del modelo en tu servidor' : '';
    $('#imgBaseURL').value = m.baseURL;
    $('#imgBaseURL').placeholder = m.defaultBaseURL;
    $('#imgKey').value = '';
    $('#imgKey').placeholder = m.key.hint ? `Guardada (termina en ${m.key.hint.slice(1)})` : m.optionalKey ? 'Opcional' : 'Pega aquí tu clave';
    $('#imgKeyHint').textContent = m.key.saved ? `Es la clave de ${m.sharedKeyWith}; déjala vacía para conservarla.`
      : m.key.fromEnv ? 'Se está usando la clave del archivo .env del servidor.'
      : `Se guarda como la clave de ${m.sharedKeyWith}.`;
  }

  const imgDraft = () => {
    const m = imgCurrent();
    return m
      ? { provider: m.id, auto: $('#imgAuto').checked, model: $('#imgModel').value.trim(), baseURL: m.editableURL ? $('#imgBaseURL').value.trim() : '', apiKey: $('#imgKey').value.trim() }
      : { provider: '', auto: $('#imgAuto').checked };
  };

  $('#imgProvider').addEventListener('change', paintImg);
  $('#imgTest').addEventListener('click', async () => {
    const out = $('#imgTestResult');
    $('#imgTest').disabled = true;
    out.hidden = false;
    out.dataset.kind = '';
    out.textContent = 'Probando…';
    try {
      out.textContent = (await api('api/ia/probar-imagen', imgDraft())).message;
      out.dataset.kind = 'ok';
    } catch (err) {
      out.textContent = err.message;
      out.dataset.kind = 'error';
    } finally {
      $('#imgTest').disabled = false;
    }
  });
  $('#sttTest').addEventListener('click', async () => {
    const out = $('#sttTestResult');
    $('#sttTest').disabled = true;
    out.hidden = false;
    out.dataset.kind = '';
    out.textContent = 'Probando…';
    try {
      out.textContent = (await api('api/ia/probar-voz', sttDraft())).message;
      out.dataset.kind = 'ok';
    } catch (err) {
      out.textContent = err.message;
      out.dataset.kind = 'error';
    } finally {
      $('#sttTest').disabled = false;
    }
  });

  function paintAiProvider() {
    const p = aiCurrent();
    const off = !p;
    $('#aiUrlField').hidden = off || !p.editableURL;
    $('#aiKeyField').hidden = off || p.local;
    $('#aiModelField').hidden = off;
    $('#aiClienteField').hidden = off;
    $('#aiTest').hidden = off;
    $('#aiTestResult').hidden = true;
    $('#aiModels').innerHTML = '';
    $('#aiModelHint').textContent = '';
    if (off) return;
    $('#aiBaseURL').value = p.baseURL;
    $('#aiBaseURL').placeholder = p.defaultBaseURL || 'http://192.168.1.20:8000/v1';
    $('#aiUrlHint').textContent = p.local
      ? `Normalmente ${p.defaultBaseURL}. Si el modelo corre en otro equipo, usa su IP.`
      : 'Dirección de la API compatible con OpenAI (termina en /v1).';
    $('#aiKey').value = '';
    $('#aiKey').placeholder = p.key.hint ? `Guardada (termina en ${p.key.hint.slice(1)})` : 'Pega aquí tu clave';
    $('#aiKeyHint').textContent = p.key.saved ? 'Déjala vacía para conservar la actual.'
      : p.key.fromEnv ? 'Se está usando la clave del archivo .env del servidor.'
      : p.needsKey ? 'Necesaria para usar este proveedor.' : 'Opcional.';
    $('#aiKeyClear').hidden = !p.key.saved;
    $('#aiModel').value = p.model;
    // Los locales y Claude sin clave responden al instante: se cargan los modelos de una vez
    if (p.local || p.id === 'anthropic') loadAiModels(true);
  }

  const aiDraft = () => {
    const p = aiCurrent();
    return p
      ? { provider: p.id, model: $('#aiModel').value.trim(), baseURL: p.editableURL ? $('#aiBaseURL').value.trim() : '', apiKey: $('#aiKey').value.trim() }
      : { provider: 'off' };
  };

  async function loadAiModels(quiet = false) {
    const hint = $('#aiModelHint');
    hint.textContent = 'Buscando modelos…';
    hint.dataset.kind = '';
    try {
      const { models, note } = await api('api/ia/modelos', aiDraft());
      $('#aiModels').innerHTML = models.map(m => `<option value="${esc(m.id)}">${esc(m.label === m.id ? '' : m.label)}</option>`).join('');
      hint.textContent = models.length
        ? `${models.length} modelo${models.length === 1 ? '' : 's'} disponible${models.length === 1 ? '' : 's'}: toca el campo para elegir.${note ? ' ' + note : ''}`
        : 'El proveedor no informó modelos; escribe el nombre a mano.';
      if (!$('#aiModel').value && models[0]) $('#aiModel').value = models[0].id;
    } catch (err) {
      hint.textContent = quiet ? '' : err.message;
      hint.dataset.kind = quiet ? '' : 'error';
    }
  }

  $('#aiProvider').addEventListener('change', () => { paintAiProvider(); paintStt(); paintImg(); });
  $('#aiLoadModels').addEventListener('click', () => loadAiModels());
  $('#aiKey').addEventListener('change', () => { if ($('#aiKey').value.trim()) loadAiModels(true); });

  $('#aiTest').addEventListener('click', async () => {
    const out = $('#aiTestResult');
    const btn = $('#aiTest');
    btn.disabled = true;
    out.hidden = false;
    out.dataset.kind = '';
    out.textContent = 'Probando…';
    try {
      out.textContent = (await api('api/ia/probar', aiDraft())).message;
      out.dataset.kind = 'ok';
    } catch (err) {
      out.textContent = err.message;
      out.dataset.kind = 'error';
    } finally {
      btn.disabled = false;
    }
  });

  async function saveAi(extra = {}) {
    try {
      aiConfig = await api('api/ia/config', { ...aiDraft(), cliente: $('#aiCliente').checked, stt: sttDraft(), img: imgDraft(), ...extra });
      ai.info = aiConfig.status;
      paintAiInfo();
      paintAiProvider();
      paintStt();
      paintImg();
      await loadAi();
      toast(extra.clearKey ? 'Clave eliminada' : 'Ajustes de IA guardados');
    } catch (err) {
      toast(err.message);
    }
  }

  $('#aiForm').addEventListener('submit', e => { e.preventDefault(); saveAi(); });
  $('#aiKeyClear').addEventListener('click', () => {
    const p = aiCurrent();
    askConfirm(`¿Quitar la clave de ${p.label}?`, 'El asistente dejará de funcionar con este proveedor hasta que pegues una nueva.', () => saveAi({ clearKey: true }));
  });

  function confirmDeleteItem(item) {
    askConfirm(`¿Eliminar “${item.name}”?`,
      'El producto desaparecerá del menú. Si solo se acabó por hoy, mejor márcalo como agotado.',
      () => {
        menu.items = menu.items.filter(i => i.id !== item.id);
        saveMenu();
        renderMenu();
        toast(`${item.name} eliminado`);
      });
  }

  // Formulario de categoría
  let editingCat = null;

  function openCatForm(cat = null) {
    editingCat = cat;
    $('#catSheetTitle').textContent = cat ? 'Editar categoría' : 'Nueva categoría';
    $('#catSubmit').textContent = cat ? 'Guardar cambios' : 'Crear categoría';
    $('#cName').value = cat ? cat.name : '';
    $('#cDesc').value = cat ? cat.desc : '';
    setCatError('');
    openSheet($('#catSheet'));
    setTimeout(() => $('#cName').focus(), 80);
  }

  function setCatError(msg) {
    $('#cNameError').textContent = msg;
    $('#cName').classList.toggle('is-error', Boolean(msg));
  }
  $('#cName').addEventListener('input', () => setCatError(''));

  $('#catForm').addEventListener('submit', e => {
    e.preventDefault();
    const name = clean($('#cName').value, 30);
    const desc = clean($('#cDesc').value, 120);
    if (!name) return setCatError('Escribe el nombre de la categoría.');
    if (menu.categories.some(c => c.name.toLowerCase() === name.toLowerCase() && c.id !== editingCat?.id)) {
      return setCatError(`Ya existe la categoría “${name}”.`);
    }
    if (editingCat) {
      Object.assign(editingCat, { name, desc });
      toast(`Categoría ${name} actualizada`);
    } else {
      menu.categories.push({ id: Store.uid(), name, desc });
      toast(`Categoría ${name} creada`);
    }
    saveMenu();
    closeSheet();
    renderMenu();
  });

  function confirmDeleteCat(cat) {
    const n = menu.items.filter(i => i.cat === cat.id).length;
    askConfirm(`¿Eliminar la categoría ${cat.name}?`,
      n ? `También se eliminarán sus ${n} producto${n === 1 ? '' : 's'}. Esta acción no se puede deshacer.` : 'La categoría está vacía.',
      () => {
        menu.categories = menu.categories.filter(c => c.id !== cat.id);
        menu.items = menu.items.filter(i => i.cat !== cat.id);
        saveMenu();
        renderMenu();
        toast(`Categoría ${cat.name} eliminada`);
      });
  }

  // ---------- Copiar enlace ----------
  async function copyLink(t) {
    const url = urlFor(t);
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const ta = Object.assign(document.createElement('textarea'), { value: url });
      document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
    }
    toast('Enlace copiado');
  }

  // ---------- Tarjeta PNG para descargar ----------
  const loadImage = src => new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = rej;
    img.src = src;
  });

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  async function downloadCard(t) {
    toast('Generando imagen…');
    await Promise.all([
      document.fonts.load('400 72px "Marck Script"'),
      document.fonts.load(`800 200px ${BRAND_FONT}`),
      document.fonts.load(`500 40px ${BRAND_FONT}`)
    ]).catch(() => {});

    const W = 1080, H = 1500;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');

    const bg = ctx.createRadialGradient(W / 2, 0, 50, W / 2, 0, H);
    bg.addColorStop(0, '#1e1e1e');
    bg.addColorStop(1, '#0a0a0a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(255,255,255,.14)';
    ctx.lineWidth = 3;
    roundRect(ctx, 36, 36, W - 72, H - 72, 48);
    ctx.stroke();

    const [logo, qr] = await Promise.all([
      loadImage('assets/logo.svg'),
      loadImage(qrDataUrl(urlFor(t), 1000))
    ]);
    const ratio = logo.naturalHeight / logo.naturalWidth || 84 / 114; // proporción del logo de cada restaurante
    const lw = Math.min(460, 330 / ratio), lh = lw * ratio;
    ctx.drawImage(logo, (W - lw) / 2, 90, lw, lh);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#a7a19a';
    ctx.font = '400 72px "Marck Script"';
    ctx.fillText('Mesa', W / 2, 520);
    ctx.fillStyle = '#f7f3ec';
    ctx.font = `800 170px ${BRAND_FONT}`;
    ctx.fillText(t.numero, W / 2, 680);
    if (t.zona) {
      ctx.fillStyle = '#a7a19a';
      ctx.font = `500 40px ${BRAND_FONT}`;
      ctx.fillText(t.zona.toUpperCase().split('').join(' '), W / 2, 745);
    }

    const box = 560, bx = (W - box) / 2, by = 790;
    ctx.fillStyle = '#ffffff';
    roundRect(ctx, bx, by, box, box, 40);
    ctx.fill();
    const pad = 36;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(qr, bx + pad, by + pad, box - pad * 2, box - pad * 2);
    ctx.imageSmoothingEnabled = true;

    // Sello del logo en el centro del QR (nivel de corrección H)
    const s = 118, sx = W / 2 - s / 2, sy = by + box / 2 - s / 2;
    ctx.fillStyle = '#ffffff';
    roundRect(ctx, sx - 10, sy - 10, s + 20, s + 20, 26); ctx.fill();
    ctx.fillStyle = '#0a0a0a';
    roundRect(ctx, sx, sy, s, s, 20); ctx.fill();
    const iw = (s - 20) * Math.min(1, 1 / ratio), ih = iw * ratio;
    ctx.drawImage(logo, sx + s / 2 - iw / 2, sy + s / 2 - ih / 2, iw, ih);

    ctx.fillStyle = '#f7f3ec';
    ctx.font = `600 40px ${BRAND_FONT}`;
    ctx.fillText('Escanea, elige y pide por WhatsApp', W / 2, by + box + 80);

    const a = document.createElement('a');
    a.download = `${SLUG}-mesa-${t.numero}.png`;
    a.href = c.toDataURL('image/png');
    a.click();
    toast(`QR de la mesa ${t.numero} descargado`);
  }

  // ---------- Impresión ----------
  function printTables(list) {
    $('#printArea').innerHTML = list.map(t => `
      <div class="pcard">
        <img class="pcard__logo" src="assets/logo-negro.svg" alt="">
        <span class="pcard__mesa">Mesa</span>
        <strong class="pcard__num">${esc(t.numero)}</strong>
        ${t.zona ? `<span class="pcard__zone">${esc(t.zona)}</span>` : ''}
        <img class="pcard__qr" src="${qrDataUrl(urlFor(t), 600)}" alt="">
        <p class="pcard__cta">Escanea para ver el menú y pedir por WhatsApp</p>
      </div>`).join('');
    const imgs = $$('#printArea img');
    Promise.all(imgs.map(img => img.complete ? null : new Promise(r => { img.onload = img.onerror = r; })))
      .then(() => setTimeout(() => window.print(), 60));
  }

  // ---------- Ajustes ----------
  function fillSettings() {
    settings = Store.getSettings();
    $('#setWhatsapp').value = settings.whatsapp || '';
    $('#setMenuUrl').value = settings.menuUrl || '';
    $('#setMenuUrl').placeholder = Store.defaultMenuUrl();
  }

  $('#settingsForm').addEventListener('submit', e => {
    e.preventDefault();
    const whatsapp = $('#setWhatsapp').value.replace(/\D/g, '');
    const menuUrl = $('#setMenuUrl').value.trim();
    if (whatsapp.length < 10) { $('#setWhatsapp').classList.add('is-error'); return toast('Revisa el número de WhatsApp'); }
    if (menuUrl) {
      try { new URL(menuUrl); } catch { $('#setMenuUrl').classList.add('is-error'); return toast('La dirección del menú no es válida'); }
    }
    $$('#settingsForm .is-error').forEach(el => el.classList.remove('is-error'));
    settings = { ...settings, whatsapp, menuUrl };
    Store.saveSettings(settings);
    qrCache.clear();
    toast('Ajustes guardados');
  });

  $('#exportBtn').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify({ mesas: tables, exportado: new Date().toISOString() }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${SLUG}-mesas.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });

  $('#importInput').addEventListener('change', async e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      const list = (Array.isArray(data) ? data : data.mesas || [])
        .map(t => ({ id: Store.uid(), numero: cleanNum(t.numero), zona: String(t.zona || '').slice(0, 30), capacidad: Number(t.capacidad) || 4 }))
        .filter((t, i, arr) => t.numero && arr.findIndex(x => x.numero === t.numero) === i);
      if (!list.length) throw new Error('vacío');
      tables = list;
      Store.saveTables(tables);
      toast(`${list.length} mesas importadas`);
    } catch {
      toast('El archivo no tiene un formato válido');
    }
  });

  $('#resetBtn').addEventListener('click', () => {
    tables = Store.resetTables();
    toast('Mesas de ejemplo restablecidas');
  });

  $('#resetMenuBtn').addEventListener('click', () => {
    askConfirm('¿Restablecer el menú original?',
      'Se perderán los productos, precios y categorías que hayas cambiado en el panel.',
      () => {
        menu = Store.resetMenu();
        toast('Menú original restablecido');
      });
  });

  // ---------- Toast ----------
  let toastTimer;
  function toast(msg) {
    const el = $('#toast');
    el.innerHTML = `${ICON('check')}<span>${esc(msg)}</span>`;
    el.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-show'), 2000);
  }

  // ---------- Inicio ----------
  hydrateIcons();
  loadAi();
  let authed = false;
  try { adminPin = sessionStorage.getItem(SESSION_KEY) || ''; } catch { /* sin sesión guardada */ }
  authed = adminPin === CFG.adminPin;
  if (authed) showApp();
  else setTimeout(() => $('#pinInput').focus(), 200);
})();
