(() => {
  'use strict';

  const CFG = window.CASONA_CONFIG;
  const Store = window.CasonaStore;
  // Carta gestionada desde el panel (si no hay cambios, la de menu-data.js)
  const MENU = Store.getMenu();
  const settings = Store.getSettings();

  const $ = (sel, el = document) => el.querySelector(sel);
  const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
  const fmt = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 });
  const money = n => fmt.format(n).replace(/\s/g, '');
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const photo = (id, w) => (/^(https?:|\/|\.|assets\/)/.test(id) ? id : `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=70`);
  // Imagen responsiva: el navegador elige el ancho según la pantalla y la densidad de píxeles
  const srcset = (id, widths) => (/^(https?:|\/|\.|assets\/)/.test(id) ? '' : widths.map(w => `${photo(id, w)} ${w}w`).join(', '));
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const byId = Object.fromEntries(MENU.items.map(i => [i.id, i]));
  const isOn = item => item.available !== false;

  // ---------- Mesa (viene en el QR: index.html?mesa=5&zona=Terraza) ----------
  const params = new URLSearchParams(location.search);
  const mesa = {
    numero: (params.get('mesa') || '').replace(/[^\w-]/g, '').slice(0, 6),
    zona: (params.get('zona') || '').replace(/[<>]/g, '').slice(0, 30)
  };
  const hasTable = () => Boolean(mesa.numero);
  const tableLabel = () => (hasTable() ? `Mesa ${mesa.numero}${mesa.zona ? ' · ' + mesa.zona : ''}` : 'Escanea el QR de tu mesa');

  function paintTablePills() {
    $$('[data-table-pill]').forEach(el => {
      el.textContent = tableLabel();
      el.classList.toggle('is-missing', !hasTable());
    });
  }

  // ---------- Pedido (se guarda por mesa para no perderlo al recargar) ----------
  const CART_KEY = `casona.pedido.${mesa.numero || 'sin-mesa'}`;
  // Lo que se agotó desde el panel sale del pedido guardado
  let cart = Store.read(CART_KEY, []).filter(l => byId[l.id] && isOn(byId[l.id]) && l.qty > 0);

  const saveCart = () => Store.write(CART_KEY, cart);
  const cartCount = () => cart.reduce((n, l) => n + l.qty, 0);
  const cartTotal = () => cart.reduce((n, l) => n + l.qty * byId[l.id].price, 0);
  const qtyOf = id => cart.filter(l => l.id === id).reduce((n, l) => n + l.qty, 0);

  function addToCart(id, qty = 1, note = '') {
    note = note.trim();
    const key = `${id}|${note}`;
    const line = cart.find(l => l.key === key);
    if (line) line.qty += qty;
    else cart.push({ key, id, qty, note });
    saveCart();
    refreshCart(true);
  }

  function setLineQty(key, qty) {
    cart = qty > 0 ? cart.map(l => (l.key === key ? { ...l, qty } : l)) : cart.filter(l => l.key !== key);
    saveCart();
    refreshCart();
  }

  // ---------- Render del menú ----------
  function itemTags(item, cls) {
    return item.tags.map(t => `<span class="chip ${cls}">${esc(t)}</span>`).join('');
  }

  function addButton(item) {
    return `<button class="add-btn" data-add="${item.id}" aria-label="Agregar ${esc(item.name)}">
      ${ICON('plus')}<span class="add-btn__qty" data-qty="${item.id}"></span></button>`;
  }

  function renderFeatured() {
    const featured = MENU.items.filter(i => i.featured && isOn(i));
    $('.featured').hidden = !featured.length;
    $('#featured').innerHTML = featured.map(item => `
      <article class="fcard" data-open="${item.id}" tabindex="0" aria-label="${esc(item.name)}">
        <img class="fcard__img" src="${photo(item.img, 600)}" srcset="${srcset(item.img, [400, 600, 900])}" sizes="(min-width: 760px) 300px, 72vw" alt="" loading="lazy" decoding="async">
        <div class="fcard__body">
          ${item.tags[0] ? `<span class="chip fcard__tag">${esc(item.tags[0])}</span>` : ''}
          <h3 class="fcard__name">${esc(item.name)}</h3>
          <div class="fcard__row"><span class="fcard__price">${money(item.price)}</span>${addButton(item)}</div>
        </div>
      </article>`).join('');
  }

  function renderCategories() {
    const cats = MENU.categories.filter(c => MENU.items.some(i => i.cat === c.id));
    const scroller = $('#catsScroller');
    scroller.insertAdjacentHTML('beforeend', cats.map(c =>
      `<button class="cats__chip" data-cat-link="${esc(c.id)}">${esc(c.name)}</button>`).join(''));

    $('#menu').innerHTML = cats.map((cat, idx) => {
      // Los agotados se muestran al final de su categoría
      const items = MENU.items.filter(i => i.cat === cat.id).sort((a, b) => isOn(b) - isOn(a));
      return `
      <section class="cat" id="cat-${esc(cat.id)}" data-cat="${esc(cat.id)}" aria-labelledby="t-${esc(cat.id)}">
        <header class="cat__head">
          <div class="cat__ghost" aria-hidden="true">${esc(cat.name)} · ${esc(cat.name)}</div>
          <span class="cat__num" data-reveal="left">${String(idx + 1).padStart(2, '0')} — ${items.filter(isOn).length} opciones</span>
          <h2 class="cat__title" id="t-${esc(cat.id)}" data-reveal>${esc(cat.name)}</h2>
          <p class="cat__desc" data-reveal style="--d:1">${esc(cat.desc)}</p>
        </header>
        <div class="items">
          ${items.map((item, i) => isOn(item) ? `
          <article class="item" data-open="${item.id}" data-reveal style="--d:${i % 3}" tabindex="0"
            data-search="${esc(norm(item.name + ' ' + item.desc + ' ' + cat.name))}">
            <div class="item__body">
              <h3 class="item__name">${esc(item.name)}</h3>
              <p class="item__desc">${esc(item.desc)}</p>
              <div class="item__meta"><span class="item__price">${money(item.price)}</span>${itemTags(item, 'item__tag')}</div>
            </div>
            <div class="item__media">
              <img src="${photo(item.img, 260)}" srcset="${srcset(item.img, [160, 260, 400])}" sizes="(min-width: 760px) 130px, 28vw" alt="${esc(item.name)}" loading="lazy" decoding="async">
              ${addButton(item)}
            </div>
          </article>` : `
          <article class="item is-soldout" data-reveal style="--d:${i % 3}"
            data-search="${esc(norm(item.name + ' ' + item.desc + ' ' + cat.name))}">
            <div class="item__body">
              <h3 class="item__name">${esc(item.name)}</h3>
              <p class="item__desc">${esc(item.desc)}</p>
              <div class="item__meta"><span class="item__price">${money(item.price)}</span><span class="chip item__tag item__soldout">Agotado</span></div>
            </div>
            <div class="item__media">
              <img src="${photo(item.img, 260)}" srcset="${srcset(item.img, [160, 260, 400])}" sizes="(min-width: 760px) 130px, 28vw" alt="${esc(item.name)}" loading="lazy" decoding="async">
            </div>
          </article>`).join('')}
        </div>
      </section>`;
    }).join('');
  }

  function renderMarquee() {
    // Las palabras salen de las categorías de la carta de cada restaurante
    const words = MENU.categories.filter(c => MENU.items.some(i => i.cat === c.id)).map(c => esc(c.name));
    const icon = CFG.marquesinaIcono === 'casa'
      ? '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 3 2 11h3v9h5v-6h4v6h5v-9h3z"/></svg>'
      : '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2c.9 5.4 3.6 8.1 9 9-5.4.9-8.1 3.6-9 9-.9-5.4-3.6-8.1-9-9 5.4-.9 8.1-3.6 9-9Z"/></svg>';
    const run = words.map(w => `<span class="marquee__item">${w}${icon}</span>`).join('') +
      `<span class="marquee__item"><span class="script">${esc(CFG.nombre)}</span>${icon}</span>`;
    $('#marquee').innerHTML = run + run;
  }

  // Imagen que no carga → fondo con el logo
  document.addEventListener('error', e => {
    if (e.target.tagName !== 'IMG') return;
    (e.target.closest('.item__media, .fcard, .item-sheet__media') || e.target.parentElement).classList.add('is-fallback');
  }, true);

  // ---------- Hojas (modales) ----------
  const overlay = $('#overlay');
  let openSheetEl = null;
  let lastFocus = null;

  function openSheet(sheet) {
    if (openSheetEl && openSheetEl !== sheet) openSheetEl.classList.remove('is-open');
    lastFocus = document.activeElement;
    openSheetEl = sheet;
    sheet.classList.add('is-open');
    overlay.classList.add('is-open');
    document.documentElement.classList.add('is-locked');
    $('#cartbar').classList.remove('is-on');
    setTimeout(() => sheet.querySelector('[data-close], button')?.focus({ preventScroll: true }), 60);
  }

  function closeSheet() {
    if (!openSheetEl) return;
    openSheetEl.classList.remove('is-open');
    overlay.classList.remove('is-open');
    document.documentElement.classList.remove('is-locked');
    openSheetEl = null;
    lastFocus?.focus?.({ preventScroll: true });
  }

  overlay.addEventListener('click', closeSheet);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });
  $$('[data-close]').forEach(b => b.addEventListener('click', closeSheet));

  // Deslizar hacia abajo para cerrar (móvil)
  function enableSwipe(sheet) {
    let startY = null;
    sheet.addEventListener('touchstart', e => {
      const body = sheet.querySelector('.sheet__body');
      startY = !body || body.scrollTop <= 0 ? e.touches[0].clientY : null;
    }, { passive: true });
    sheet.addEventListener('touchmove', e => {
      if (startY === null) return;
      const dy = e.touches[0].clientY - startY;
      if (dy > 0 && innerWidth < 760) { sheet.style.transition = 'none'; sheet.style.transform = `translateY(${dy}px)`; }
    }, { passive: true });
    sheet.addEventListener('touchend', e => {
      if (startY === null) return;
      const dy = e.changedTouches[0].clientY - startY;
      sheet.style.transition = ''; sheet.style.transform = '';
      startY = null;
      if (dy > 110 && innerWidth < 760) closeSheet();
    });
  }
  $$('.sheet').forEach(enableSwipe);

  // ---------- Detalle de producto ----------
  let current = null;
  let currentQty = 1;

  function openItem(id) {
    const item = byId[id];
    if (!item || !isOn(item)) return;
    current = item;
    currentQty = 1;
    const media = $('.item-sheet__media');
    media.classList.remove('is-fallback');
    $('#itemImg').srcset = srcset(item.img, [480, 720, 1080]);
    $('#itemImg').sizes = '(min-width: 560px) 560px, 100vw';
    $('#itemImg').src = photo(item.img, 720);
    $('#itemImg').alt = item.name;
    $('#itemTags').innerHTML = itemTags(item, '');
    $('#itemName').textContent = item.name;
    $('#itemDesc').textContent = item.desc;
    $('#itemPrice').textContent = money(item.price);
    $('#itemNote').value = '';
    $('#itemNote').placeholder = Store.hintsFor(catNameOf(item.cat)).note;
    paintItemQty();
    openSheet($('#itemSheet'));
  }

  function paintItemQty() {
    $('#itemQty').textContent = currentQty;
    $('#itemAddTotal').textContent = '· ' + money(current.price * currentQty);
  }

  $('#itemMinus').addEventListener('click', () => { currentQty = Math.max(1, currentQty - 1); paintItemQty(); });
  $('#itemPlus').addEventListener('click', () => { currentQty = Math.min(20, currentQty + 1); paintItemQty(); });
  $('#itemAdd').addEventListener('click', () => {
    addToCart(current.id, currentQty, $('#itemNote').value);
    flyToCart($('#itemImg'));
    toast(`${currentQty} × ${current.name} agregado`);
    closeSheet();
  });

  // Clicks en tarjetas y botones "+"
  document.addEventListener('click', e => {
    const add = e.target.closest('[data-add]');
    if (add) {
      e.stopPropagation();
      const item = byId[add.dataset.add];
      if (!item || !isOn(item)) return;
      addToCart(item.id);
      const img = add.closest('.item, .fcard')?.querySelector('img');
      flyToCart(img);
      toast(`${item.name} agregado`);
      return;
    }
    const open = e.target.closest('[data-open]');
    if (open) openItem(open.dataset.open);
  });
  document.addEventListener('keydown', e => {
    const open = e.target.closest?.('[data-open]');
    if (open && (e.key === 'Enter' || e.key === ' ') && e.target === open) { e.preventDefault(); openItem(open.dataset.open); }
  });

  // ---------- Animación "vuela al pedido" ----------
  function flyToCart(img) {
    if (!img || reduceMotion || !img.complete || !img.naturalWidth) return;
    const cartbar = $('#cartbar');
    const target = cartbar.classList.contains('is-on') ? $('.cartbar__icon') : $('#cartBtn');
    const from = img.getBoundingClientRect();
    const to = target.getBoundingClientRect();
    const fly = document.createElement('div');
    fly.className = 'fly';
    fly.innerHTML = `<img src="${img.currentSrc || img.src}" alt="">`;
    const sx = from.left + from.width / 2 - 28;
    const sy = from.top + from.height / 2 - 28;
    const ex = to.left + to.width / 2 - 28;
    const ey = to.top + to.height / 2 - 28;
    fly.style.left = '0'; fly.style.top = '0';
    document.body.appendChild(fly);
    fly.animate([
      { transform: `translate(${sx}px, ${sy}px) scale(1.4)`, opacity: 1 },
      { transform: `translate(${(sx + ex) / 2}px, ${Math.min(sy, ey) - 120}px) scale(1)`, opacity: 1, offset: .5 },
      { transform: `translate(${ex}px, ${ey}px) scale(.25)`, opacity: .3 }
    ], { duration: 750, easing: 'cubic-bezier(.5,0,.4,1)' }).onfinish = () => {
      fly.remove();
      target.classList.remove('is-bump'); void target.offsetWidth; target.classList.add('is-bump');
    };
  }

  // ---------- Pedido: UI ----------
  function refreshCart(bump = false) {
    updateAskCart();
    const count = cartCount();
    const total = cartTotal();
    const countEl = $('#cartCount');
    countEl.textContent = count;
    countEl.classList.toggle('is-on', count > 0);
    $('#cartbarCount').textContent = count;
    $('#cartbarTotal').textContent = money(total);
    $('#cartbar').classList.toggle('is-on', count > 0 && !openSheetEl);
    $('#cartTotal').textContent = money(total);

    $$('[data-qty]').forEach(el => {
      const q = qtyOf(el.dataset.qty);
      el.textContent = q;
      el.classList.toggle('is-on', q > 0);
    });

    if (bump) {
      const bar = $('#cartbar');
      bar.classList.remove('is-bump'); void bar.offsetWidth; bar.classList.add('is-bump');
    }
    if (openSheetEl === $('#cartSheet')) renderCartLines();
  }

  function renderCartLines() {
    const empty = cart.length === 0;
    $('#cartEmpty').hidden = !empty || !$('#cartDone').hidden;
    $('#cartForm').hidden = empty || !$('#cartDone').hidden;
    $('#cartFoot').hidden = empty || !$('#cartDone').hidden;
    $('#tableField').hidden = hasTable();

    $('#cartLines').innerHTML = cart.map(l => {
      const item = byId[l.id];
      return `
      <li class="line">
        <img class="line__img" src="${photo(item.img, 120)}" srcset="${srcset(item.img, [60, 120, 180])}" sizes="52px" alt="">
        <div>
          <p class="line__name">${esc(item.name)}</p>
          ${l.note ? `<p class="line__note">“${esc(l.note)}”</p>` : ''}
          <p class="line__price">${money(item.price)} c/u</p>
        </div>
        <div class="line__side">
          <span class="line__total">${money(item.price * l.qty)}</span>
          <div class="stepper stepper--sm">
            <button class="stepper__btn" data-line="${esc(l.key)}" data-delta="-1" aria-label="Quitar uno">${ICON(l.qty === 1 ? 'trash' : 'minus')}</button>
            <output class="stepper__val">${l.qty}</output>
            <button class="stepper__btn" data-line="${esc(l.key)}" data-delta="1" aria-label="Agregar uno">${ICON('plus')}</button>
          </div>
        </div>
      </li>`;
    }).join('');
  }

  $('#cartLines').addEventListener('click', e => {
    const btn = e.target.closest('[data-line]');
    if (!btn) return;
    const line = cart.find(l => l.key === btn.dataset.line);
    if (line) setLineQty(line.key, Math.min(20, line.qty + Number(btn.dataset.delta)));
  });

  function openCart() {
    $('#cartDone').hidden = true;
    $('#cartLines').hidden = false;
    renderCartLines();
    const back = $('#backToChat');
    if (back) back.hidden = !history.length;
    openSheet($('#cartSheet'));
  }

  $('#cartBtn').addEventListener('click', openCart);
  $('#cartbar').addEventListener('click', openCart);
  $('#serviceBtn').addEventListener('click', () => openSheet($('#serviceSheet')));

  // Al cerrar cualquier hoja, la barra del pedido vuelve a aparecer si hay productos
  new MutationObserver(() => { if (!openSheetEl) refreshCart(); })
    .observe(overlay, { attributes: true, attributeFilter: ['class'] });

  // ---------- WhatsApp ----------
  const SENT_KEY = `casona.enviados.${mesa.numero || 'sin-mesa'}`;

  function resolveTable() {
    if (hasTable()) return true;
    const input = $('#tableInput');
    const val = input.value.replace(/[^\w-]/g, '').slice(0, 6);
    if (!val) {
      input.classList.add('is-error', 'is-shake');
      input.focus();
      setTimeout(() => input.classList.remove('is-shake'), 450);
      toast('Escribe el número de tu mesa');
      return false;
    }
    input.classList.remove('is-error');
    mesa.numero = val;
    paintTablePills();
    return true;
  }

  function openWhatsApp(text) {
    const url = `https://wa.me/${settings.whatsapp}?text=${encodeURIComponent(text)}`;
    const win = window.open(url, '_blank');
    if (!win) location.href = url;
  }

  $('#sendOrder').addEventListener('click', () => {
    if (!cart.length || !resolveTable()) return;
    const name = $('#nameInput').value.trim();
    const comment = $('#commentInput').value.trim();
    const lines = cart.map(l => {
      const item = byId[l.id];
      return `• ${l.qty} × ${item.name} — ${money(item.price * l.qty)}${l.note ? `\n   _${l.note}_` : ''}`;
    });
    const text = [
      `*Nuevo pedido · ${CFG.nombre}*`,
      `🪑 *Mesa ${mesa.numero}*${mesa.zona ? ` (${mesa.zona})` : ''}`,
      name ? `👤 ${name}` : null,
      '',
      ...lines,
      '',
      `*Total: ${money(cartTotal())}*`,
      comment ? `📝 ${comment}` : null
    ].filter(v => v !== null).join('\n');

    openWhatsApp(text);

    const sent = Store.read(SENT_KEY, []);
    sent.push({ at: Date.now(), total: cartTotal() });
    Store.write(SENT_KEY, sent.filter(s => Date.now() - s.at < 12 * 3600e3));

    cart = [];
    saveCart();
    if (sonaMounted) { clearChat(); $('#backToChat').hidden = true; } // pedido enviado: la conversación ya cumplió
    $('#commentInput').value = '';
    $('#cartDone').hidden = false;
    $('#cartLines').hidden = true;
    refreshCart();
    renderCartLines();
  });

  $('#callWaiter').addEventListener('click', () => {
    if (!hasTable()) { closeSheet(); openCart(); toast('Indica tu número de mesa en el pedido'); return; }
    openWhatsApp(`🔔 *Mesa ${mesa.numero}*${mesa.zona ? ` (${mesa.zona})` : ''} solicita atención del mesero.`);
    closeSheet();
    toast('Avisamos al mesero');
  });

  $('#askBill').addEventListener('click', () => {
    if (!hasTable()) { closeSheet(); openCart(); toast('Indica tu número de mesa en el pedido'); return; }
    const pay = $('input[name="pay"]:checked').value;
    const sent = Store.read(SENT_KEY, []);
    const total = sent.reduce((n, s) => n + s.total, 0);
    openWhatsApp([
      `🧾 *Mesa ${mesa.numero}*${mesa.zona ? ` (${mesa.zona})` : ''} solicita la cuenta.`,
      `Medio de pago: ${pay}`,
      total ? `Pedidos enviados desde el menú: ${sent.length} · ${money(total)}` : null
    ].filter(Boolean).join('\n'));
    closeSheet();
    toast('Pedimos tu cuenta');
  });

  // ---------- Toast ----------
  let toastTimer;
  function toast(msg) {
    const el = $('#toast');
    el.innerHTML = `${ICON('check')}<span>${esc(msg)}</span>`;
    el.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-show'), 1900);
  }

  // ---------- Navegación de categorías ----------
  const topbarH = () => $('#topbar').offsetHeight;
  const navH = () => $('#cats').offsetHeight;
  const root = document.documentElement;
  const barHidden = () => root.classList.contains('bar-hidden');
  const headerH = () => (barHidden() ? 0 : topbarH()) + navH();

  // La barra de categorías se pega justo debajo de la barra superior (cuya altura cambia con el notch)
  const measureTopbar = () => root.style.setProperty('--topbar-h', `${topbarH()}px`);

  function scrollToEl(el) {
    const top = el.getBoundingClientRect().top + scrollY;
    // Al bajar la barra superior se oculta, así que solo se descuenta la de categorías
    const offset = top > scrollY ? navH() : topbarH() + navH();
    scrollTo({ top: top - offset + 2, behavior: reduceMotion ? 'auto' : 'smooth' });
  }

  function setActiveChip(id) {
    const chips = $$('.cats__chip');
    const chip = chips.find(c => c.dataset.catLink === id);
    chips.forEach(c => c.classList.toggle('is-active', c === chip));
    const ind = $('#catsIndicator');
    if (!chip) { ind.style.width = '0'; return; }
    ind.style.width = chip.offsetWidth + 'px';
    ind.style.transform = `translateX(${chip.offsetLeft}px)`;
    const sc = $('#catsScroller');
    sc.scrollTo({ left: chip.offsetLeft - sc.clientWidth / 2 + chip.offsetWidth / 2, behavior: 'smooth' });
  }

  $('#catsScroller').addEventListener('click', e => {
    const chip = e.target.closest('[data-cat-link]');
    if (chip) scrollToEl($(`#cat-${chip.dataset.catLink}`));
  });

  $$('[data-scroll-to]').forEach(a => a.addEventListener('click', e => {
    e.preventDefault();
    scrollToEl($('.featured'));
  }));

  // ---------- Búsqueda ----------
  $('#searchToggle').addEventListener('click', () => {
    const box = $('#search');
    const open = !box.classList.contains('is-open');
    box.classList.toggle('is-open', open);
    $('#searchToggle').classList.toggle('is-active', open);
    $('#searchToggle').setAttribute('aria-expanded', open);
    if (open) {
      if ($('#cats').getBoundingClientRect().top > headerH() + 1) scrollToEl($('#menu'));
      setTimeout(() => $('#searchInput').focus({ preventScroll: true }), 50);
    } else {
      $('#searchInput').value = '';
      applySearch('');
    }
  });

  function applySearch(q) {
    const terms = norm(q).split(/\s+/).filter(Boolean);
    let any = false;
    $$('.cat').forEach(sec => {
      let visible = 0;
      $$('.item', sec).forEach(it => {
        const ok = terms.every(t => it.dataset.search.includes(t));
        it.hidden = !ok;
        if (ok) { visible++; it.classList.add('is-in'); }
      });
      sec.hidden = visible === 0;
      any = any || visible > 0;
    });
    $('#emptySearch').hidden = any;
  }
  $('#searchInput').addEventListener('input', e => applySearch(e.target.value));

  // ---------- Animaciones de scroll ----------
  function setupReveal() {
    const els = $$('[data-reveal]');
    if (reduceMotion || !('IntersectionObserver' in window)) { els.forEach(el => el.classList.add('is-in')); return; }
    const io = new IntersectionObserver(entries => {
      entries.forEach(en => {
        if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: .12 });
    els.forEach(el => io.observe(el));
  }

  // La categoría activa es la última cuya cabecera ya pasó bajo la barra de categorías
  let activeCat = null;
  function updateActiveCategory() {
    const line = headerH() + innerHeight * 0.25;
    let id = null;
    $$('.cat:not([hidden])').forEach(sec => {
      if (sec.getBoundingClientRect().top <= line) id = sec.dataset.cat;
    });
    if (id !== activeCat) { activeCat = id; setActiveChip(id); }
  }

  const hero = $('#hero');
  const heroBg = $('#heroBg');
  const heroContent = $('#heroContent');
  const topbar = $('#topbar');
  const progress = $('#progress');
  const marqueeSkew = $('#marqueeSkew');
  const ghosts = () => $$('.cat__ghost');
  let lastY = scrollY;
  let skew = 0;
  let ticking = false;

  function onScroll() {
    const y = scrollY;
    const max = document.documentElement.scrollHeight - innerHeight;
    progress.style.transform = `scaleX(${max > 0 ? y / max : 0})`;
    topbar.classList.toggle('is-solid', y > hero.offsetHeight - 90);
    // El botón del asistente aparece cuando la barra de IA del inicio ya quedó atrás
    $('#askOpen')?.classList.toggle('is-on', y > hero.offsetHeight * 0.6);

    // Barra superior: se oculta al bajar por el menú y vuelve al subir
    const delta = y - lastY;
    const pastHero = y > hero.offsetHeight;
    const searching = $('#search').classList.contains('is-open');
    if (!pastHero || searching || delta < -6) root.classList.remove('bar-hidden');
    else if (delta > 6) root.classList.add('bar-hidden');

    if (!reduceMotion) {
      // Parallax del hero
      if (y < hero.offsetHeight) {
        const p = y / hero.offsetHeight;
        heroBg.style.transform = `translate3d(0, ${y * 0.35}px, 0)`;
        heroContent.style.transform = `translate3d(0, ${y * 0.18}px, 0) scale(${1 - p * 0.08})`;
        // Con Sona se mantiene nítido hasta casi la mitad del inicio, para poder usar su barra al bajar
        heroContent.style.opacity = String(sonaMounted ? Math.min(1, Math.max(0, 1 - (p - 0.4) * 2.2)) : 1 - p * 1.3);
      }
      // Títulos fantasma que se desplazan con el scroll
      ghosts().forEach(g => {
        const r = g.parentElement.getBoundingClientRect();
        if (r.bottom < -200 || r.top > innerHeight + 200) return;
        const prog = (innerHeight - r.top) / (innerHeight + r.height);
        g.style.setProperty('--gx', `${(0.5 - prog) * 40}%`);
      });
      // La marquesina se inclina según la velocidad del scroll
      const v = y - lastY;
      skew = Math.max(-12, Math.min(12, v * 0.35));
      marqueeSkew.style.transform = `skewX(${-skew}deg)`;
    }
    updateActiveCategory();
    lastY = y;
    ticking = false;
  }

  addEventListener('scroll', () => {
    if (!ticking) { ticking = true; requestAnimationFrame(onScroll); }
  }, { passive: true });

  // La marquesina vuelve a su sitio cuando el scroll se detiene
  let settleTimer;
  addEventListener('scroll', () => {
    clearTimeout(settleTimer);
    settleTimer = setTimeout(() => { marqueeSkew.style.transform = 'skewX(0deg)'; }, 120);
  }, { passive: true });

  // Carrusel de favoritos: la tarjeta centrada crece y la foto hace parallax
  function setupRail() {
    const rail = $('#featured');
    const paint = () => {
      const mid = rail.getBoundingClientRect().left + rail.clientWidth / 2;
      $$('.fcard', rail).forEach(card => {
        const r = card.getBoundingClientRect();
        const d = (r.left + r.width / 2 - mid) / rail.clientWidth;
        card.style.setProperty('--s', (1 - Math.min(Math.abs(d), 1) * 0.1).toFixed(3));
        card.querySelector('.fcard__img').style.setProperty('--px', `${(-d * 12).toFixed(2)}%`);
      });
    };
    if (reduceMotion) return;
    let raf;
    rail.addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(paint); }, { passive: true });
    addEventListener('resize', paint);
    paint();
  }

  // ---------- Splash con el logo animado ----------
  async function runSplash() {
    const splash = $('#splash');
    const holder = $('#splashLogo');
    try {
      const res = await fetch('assets/logo.svg');
      if (!res.ok) throw new Error(res.status);
      holder.innerHTML = await res.text();
      const parts = [...holder.querySelectorAll('svg > g > *')];
      parts.forEach((el, i) => el.style.setProperty('--i', i));
      parts.at(-2)?.classList.add('logo-swoosh');
      parts.at(-1)?.classList.add('logo-text');
    } catch {
      holder.innerHTML = '<img src="assets/logo.svg" alt="">';
    }
    const done = () => {
      splash.classList.add('is-done');
      document.body.classList.add('is-ready');
      setTimeout(() => splash.remove(), 900);
    };
    splash.addEventListener('click', done, { once: true });
    setTimeout(done, reduceMotion ? 50 : 1400);
  }

  // ---------- Asistente con IA: recomendaciones y pedidos ----------
  // Recomienda platos de la carta con la IA del servidor. Si no hay servidor o la IA está
  // apagada (plan sin IA), la barra busca en la carta como siempre.
  // Cortas para que quepan completas en el celular
  const ASK_PHRASES = [
    '¿Qué se le antoja hoy?',
    '¿Algo caliente para el frío?',
    '¿Para compartir en familia?',
    '¿Prefiere algo ligero?',
    'Ej.: dos perros y una gaseosa'
  ];
  const THINKING = ['Con mucho gusto, un momento…', 'Buscando algo delicioso para usted…', 'Ya le ayudamos a elegir…'];
  let askAvailable = null; // null mientras se consulta el servidor
  const catNameOf = id => MENU.categories.find(c => c.id === id)?.name || '';

  async function checkAsk() {
    try {
      const res = await fetch('api/ia/estado', { cache: 'no-store' });
      askAvailable = res.ok && Boolean((await res.json()).cliente);
    } catch {
      askAvailable = false;
    }
  }

  // Frases que se escriben solas dentro de la barra mientras está vacía
  function runGhost() {
    const input = $('#askInput');
    const ghost = $('#askGhost');
    const bar = $('#askBar');
    const idle = () => !input.value && document.activeElement !== input;
    const paint = () => bar.classList.toggle('is-ghosting', idle());
    ['input', 'focus', 'blur'].forEach(ev => input.addEventListener(ev, paint));
    paint();
    if (reduceMotion) { ghost.textContent = ASK_PHRASES[0]; return; }
    let phrase = 0, chars = 0, deleting = false;
    const step = () => {
      const text = ASK_PHRASES[phrase];
      if (!idle()) { chars = 0; deleting = false; ghost.textContent = ''; return setTimeout(step, 600); }
      chars += deleting ? -1 : 1;
      ghost.textContent = text.slice(0, chars);
      if (!deleting && chars === text.length) { deleting = true; return setTimeout(step, 2200); }
      if (deleting && chars === 0) { deleting = false; phrase = (phrase + 1) % ASK_PHRASES.length; return setTimeout(step, 350); }
      setTimeout(step, deleting ? 22 : 48);
    };
    setTimeout(step, 1600);
  }

  function typeText(el, text, onDone) {
    if (reduceMotion) { el.textContent = text; onDone?.(); return; }
    let i = 0;
    el.textContent = '';
    const tick = () => { el.textContent = text.slice(0, ++i); if (i < text.length) setTimeout(tick, 14); else onDone?.(); };
    tick();
  }

  function askCard(item) {
    return `
      <article class="askcard" data-open="${item.id}" tabindex="0" aria-label="${esc(item.name)}">
        <img class="askcard__img" src="${photo(item.img, 200)}" srcset="${srcset(item.img, [120, 200, 300])}" sizes="84px" alt="" loading="lazy" decoding="async">
        <div class="askcard__body">
          <h3 class="askcard__name">${esc(item.name)}</h3>
          <p class="askcard__desc">${esc(item.desc)}</p>
          <span class="askcard__price">${money(item.price)}</span>
        </div>
        ${addButton(item)}
      </article>`;
  }

  // Sin IA: se busca en la carta con las palabras del cliente
  function searchInstead(question) {
    closeSheet();
    const box = $('#search');
    box.classList.add('is-open');
    $('#searchToggle').classList.add('is-active');
    $('#searchToggle').setAttribute('aria-expanded', 'true');
    const words = norm(question).replace(/[^\w\s]/g, ' ').split(/\s+/).filter(w => w.length > 3);
    // Primero la frase completa; si no hay nada, la palabra que más resultados da
    const tries = [question, ...words];
    let used = question;
    for (const t of tries) {
      $('#searchInput').value = t;
      applySearch(t);
      used = t;
      if ($('#emptySearch').hidden) break;
    }
    if (!$('#emptySearch').hidden) { $('#searchInput').value = ''; applySearch(''); toast('No encontramos ese producto, pero le invitamos a ver toda la carta'); }
    else if (used !== question) toast(`Esto es lo que tenemos de “${used}”`);
    scrollToEl($('#menu'));
  }

  // ---------- Asistente de pedidos (chat) ----------
  // El cliente escribe lo que quiere; la IA ofrece las opciones de la carta para cada cosa,
  // el cliente toca la que quiere y la app la agrega al carrito con la cantidad que pidió.
  // La IA nunca agrega ni envía nada sola: el pedido se confirma en el carrito.
  const history = []; // { rol: 'cliente' | 'asistente', texto }

  // La conversación se guarda en esta pestaña (sessionStorage): sobrevive a ir al carrito y a
  // recargar, sin volver a llamar a la IA. Se borra con la X de la ventana o al enviar el pedido.
  const CHAT_KEY = `casona.chat.${mesa.numero || 'sin-mesa'}`;
  let saveTimer;
  function saveChat() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try {
        if (!history.length) return sessionStorage.removeItem(CHAT_KEY);
        const copy = $('#askChat').cloneNode(true);
        copy.querySelectorAll('.is-thinking').forEach(el => el.closest('.askmsg')?.remove());
        sessionStorage.setItem(CHAT_KEY, JSON.stringify({ html: copy.innerHTML, history: history.slice(-12) }));
      } catch { /* sin almacenamiento: queda solo en memoria */ }
    }, 300);
  }

  function restoreChat() {
    try {
      const saved = JSON.parse(sessionStorage.getItem(CHAT_KEY) || 'null');
      if (!saved?.html || !Array.isArray(saved.history)) return;
      $('#askChat').innerHTML = saved.html;
      history.push(...saved.history);
    } catch { /* datos dañados: se empieza de cero */ }
  }

  function clearChat() {
    clearTimeout(saveTimer);
    history.length = 0;
    $('#askChat').innerHTML = '';
    try { sessionStorage.removeItem(CHAT_KEY); } catch { /* nada que borrar */ }
  }
  const START_CHIPS = ['¿Qué me recomienda?', 'Lo más pedido', 'Algo para compartir'];

  const chipsHtml = list => list.length
    ? `<div class="askchips askchips--chat">${list.map(t => `<button type="button" data-ask="${esc(t)}">${esc(t)}</button>`).join('')}</div>`
    : '';

  // Mensajes del cliente: se baja al final para ver lo que escribió
  function scrollChat() {
    const body = $('#askSheet .sheet__body');
    requestAnimationFrame(() => body.scrollTo({ top: body.scrollHeight, behavior: reduceMotion ? 'auto' : 'smooth' }));
  }

  // Respuestas de la IA: la vista se queda en el inicio del mensaje, para leerlo desde arriba.
  // Se mueve directamente (sin esperar a requestAnimationFrame) para que no dependa del render.
  function scrollToStart(el) {
    const body = $('#askSheet .sheet__body');
    const offset = el.getBoundingClientRect().top - body.getBoundingClientRect().top + body.scrollTop - 12;
    body.scrollTo({ top: Math.max(0, offset), behavior: 'auto' });
  }

  // Solo el último mensaje conserva sus respuestas rápidas
  const clearOldChips = () => $$('#askChat .askchips--chat').forEach(el => el.remove());

  function addBubble(rol, html) {
    clearOldChips();
    const el = document.createElement('div');
    el.className = `askmsg askmsg--${rol}`;
    el.innerHTML = rol === 'asistente'
      ? `<img class="askreply__avatar" src="assets/logo-cuadrado.svg" alt=""><div class="askmsg__content">${html}</div>`
      : `<div class="askmsg__content">${html}</div>`;
    $('#askChat').appendChild(el);
    if (rol === 'asistente') scrollToStart(el); else scrollChat();
    saveChat();
    return el;
  }

  function updateAskCart() {
    const btn = $('#askCart');
    if (!btn) return;
    const count = cartCount();
    btn.hidden = count === 0;
    $('#askCartText').textContent = `Su pedido: ${count} producto${count === 1 ? '' : 's'} · ${money(cartTotal())}`;
  }

  // Cada opción lleva su propio conteo: con "dos hamburguesas" puede tocar dos veces la misma
  // o una de cada. Al completar la cantidad pedida, todo pasa al carrito.
  function groupHtml(g, i) {
    const opts = g.opciones.map(id => byId[id]).filter(item => item && isOn(item));
    if (!opts.length) return '';
    return `
      <div class="askgroup" data-group="${i}" data-cant="${g.cantidad}" data-texto="${esc(g.texto)}">
        <div class="askgroup__head">
          <span class="askgroup__title">${esc(g.texto)}</span>
          <div class="stepper stepper--sm">
            <button type="button" class="stepper__btn" data-step="-1" aria-label="Uno menos">${ICON('minus')}</button>
            <output class="stepper__val">${g.cantidad}</output>
            <button type="button" class="stepper__btn" data-step="1" aria-label="Uno más">${ICON('plus')}</button>
          </div>
        </div>
        <p class="askgroup__hint"></p>
        <div class="askgroup__opts">
          ${opts.map(item => `
          <div class="askopt" data-pick="${item.id}" data-count="0" role="button" tabindex="0" aria-label="Elegir ${esc(item.name)}">
            <img src="${photo(item.img, 120)}" srcset="${srcset(item.img, [80, 120, 180])}" sizes="56px" alt="" loading="lazy" decoding="async">
            <span class="askopt__body"><span class="askopt__name">${esc(item.name)}</span><span class="askopt__price">${money(item.price)}</span></span>
            <span class="askopt__actions">
              <button type="button" class="askopt__minus" data-unpick aria-label="Quitar uno">${ICON('minus')}</button>
              <span class="askopt__count"></span>
              <span class="askopt__add">Elegir</span>
            </span>
          </div>`).join('')}
        </div>
      </div>`;
  }

  const groupPicks = group => [...group.querySelectorAll('.askopt')].map(o => ({ id: o.dataset.pick, n: Number(o.dataset.count) || 0 }));

  function paintGroup(group) {
    const target = Number(group.dataset.cant) || 1;
    const picks = groupPicks(group);
    const chosen = picks.reduce((n, p) => n + p.n, 0);
    group.querySelectorAll('.askopt').forEach(o => {
      const n = Number(o.dataset.count) || 0;
      o.classList.toggle('is-picked', n > 0);
      o.querySelector('.askopt__count').textContent = n ? `× ${n}` : '';
      o.querySelector('.askopt__add').textContent = n ? '+1' : 'Elegir';
    });
    const left = target - chosen;
    group.querySelector('.askgroup__hint').textContent = target === 1
      ? (picks.length > 1 ? 'Elija una opción' : '')
      : chosen === 0 ? `Elija ${target}: pueden ser iguales o diferentes` : `Lleva ${chosen} de ${target} · falta${left === 1 ? '' : 'n'} ${left}`;
    if (chosen >= target && chosen > 0) commitGroup(group);
    saveChat();
  }

  // Completó la cantidad: todo lo elegido pasa al carrito y se le avisa
  function commitGroup(group) {
    if (group.classList.contains('is-done')) return;
    const picks = groupPicks(group).filter(p => p.n > 0 && byId[p.id]);
    picks.forEach(p => addToCart(p.id, p.n));
    const parts = picks.map(p => `${p.n} × ${byId[p.id].name}`);
    const total = picks.reduce((n, p) => n + p.n * byId[p.id].price, 0);
    group.classList.add('is-done');
    group.innerHTML = `<p class="askgroup__done">${ICON('check')}<span><strong>${esc(parts.join(' y '))}</strong> agregado${picks.length > 1 || picks[0].n > 1 ? 's' : ''} al carrito · ${money(total)}</span></p>`;
    history.push({ rol: 'asistente', texto: `(El cliente eligió ${parts.join(' y ')}; ya está en el carrito.)` });
    toast(`${parts.join(' y ')} agregado`);
    // Cuando ya eligió todo lo de esa respuesta, se le recuerda confirmar
    const content = group.closest('.askmsg__content');
    if (content && !content.querySelector('.askgroup:not(.is-done)') && !content.dataset.notified) {
      content.dataset.notified = '1';
      addBubble('asistente', `<p class="askmsg__text">¡Listo! Ya lo tiene en su carrito. Recuerde <strong>confirmar su pedido en el carrito</strong> para enviarlo.</p>
        <button type="button" class="btn btn--light btn--sm askmsg__cta" data-go-cart>Ir al carrito</button>
        ${chipsHtml(['Agregar una bebida', 'Ver los postres', 'Eso es todo'])}`);
    }
    updateAskCart();
  }

  function renderReply(bubble, data) {
    clearOldChips();
    const content = bubble.querySelector('.askmsg__content');
    content.innerHTML = '<p class="askmsg__text"></p>';
    typeText(content.querySelector('.askmsg__text'), data.mensaje, saveChat);
    const groups = data.pedidos.map(groupHtml).join('');
    const recs = data.recomendados.map(id => byId[id]).filter(i => i && isOn(i));
    content.insertAdjacentHTML('beforeend',
      (groups ? `<div class="askgroups">${groups}</div>` : '') +
      (recs.length ? `<div class="askitems">${recs.map(askCard).join('')}</div>` : '') +
      (data.listo && cart.length ? '<button type="button" class="btn btn--light btn--sm askmsg__cta" data-go-cart>Revisar y confirmar mi pedido</button>' : '') +
      chipsHtml(data.sugerencias));
    content.querySelectorAll('.askgroup').forEach(paintGroup);
    refreshCart();
    // Con la respuesta ya dibujada, la vista vuelve al inicio del mensaje
    scrollToStart(bubble);
  }

  // Tocar una opción suma una unidad; el botón − la quita
  function pick(opt, delta = 1) {
    const group = opt.closest('.askgroup');
    if (!group || group.classList.contains('is-done')) return;
    opt.dataset.count = Math.max(0, (Number(opt.dataset.count) || 0) + delta);
    paintGroup(group);
  }

  function openAskSheet() {
    if (!$('#askChat').children.length) {
      addBubble('asistente', `<p class="askmsg__text">Hola, soy ${ASSISTANT}. Con gusto le ayudo: escriba lo que desea pedir, por ejemplo: <em>“Quiero dos perros calientes y una hamburguesa”</em>, o pídanos una recomendación.</p>${chipsHtml(START_CHIPS)}`);
    }
    updateAskCart();
    if (openSheetEl !== $('#askSheet')) openSheet($('#askSheet'));
    scrollChat();
    setTimeout(() => $('#askAgainInput').focus({ preventScroll: true }), 120);
  }

  async function ask(question) {
    question = question.trim().slice(0, 300);
    if (!question) return;
    if (askAvailable === null) await checkAsk();
    if (!askAvailable) return searchInstead(question);

    if (openSheetEl !== $('#askSheet')) openAskSheet();
    addBubble('cliente', `<p class="askmsg__text">${esc(question)}</p>`);
    const bubble = addBubble('asistente', `<p class="askmsg__text is-thinking">${THINKING[Math.floor(Math.random() * THINKING.length)]}</p>`);

    const carta = MENU.items.filter(isOn).map(i => ({ id: i.id, name: i.name, price: i.price, cat: catNameOf(i.cat), tags: i.tags, desc: i.desc }));
    try {
      const res = await fetch('api/ia/asistente', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mensaje: question, historial: history.slice(-6), carta, carrito: cart.map(l => ({ id: l.id, qty: l.qty, note: l.note })), mesa: mesa.numero })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Lo sentimos, algo falló. ¿Lo intentamos de nuevo?');
      history.push({ rol: 'cliente', texto: question }, { rol: 'asistente', texto: data.mensaje });
      renderReply(bubble, data);
    } catch (err) {
      if (err instanceof TypeError) { askAvailable = false; bubble.remove(); return searchInstead(question); } // sin servidor
      bubble.querySelector('.askmsg__content').innerHTML = `<p class="askmsg__text">${esc(err.message)}</p>`;
    }
  }

  // ---------- Montaje de Sona ----------
  // Nada de Sona está en el HTML: solo se agrega si el servidor confirma la suscripción.
  // Sin ella, el menú queda como siempre (sin barra, sin botón, sin chat en el DOM).
  let sonaMounted = false;
  const ASSISTANT = esc(CFG.asistente || 'Sona');
  const SONA_HERO = `
        <form class="askbar hero-in" id="askBar" style="--i:4" role="search" autocomplete="off">
          <span class="askbar__icon" aria-hidden="true"><i data-icon="sparkle"></i></span>
          <label class="sr-only" for="askInput">¿Qué se le antoja?</label>
          <input class="askbar__input" id="askInput" maxlength="200" enterkeyhint="send" placeholder="¿Qué se le antoja?">
          <span class="askbar__ghost" id="askGhost" aria-hidden="true"></span>
          <button class="askbar__send" aria-label="Preguntar"><i data-icon="arrowRight"></i></button>
        </form>
        <div class="askchips hero-in" id="askChips" style="--i:5">
          <button type="button" data-ask="Algo caliente para el frío">Para el frío</button>
          <button type="button" data-ask="Algo para compartir entre varias personas">Para compartir</button>
          <button type="button" data-ask="¿Cuáles son los platos más pedidos de la casa?">Lo más pedido</button>
          <button type="button" data-ask="Un postre o algo dulce">Algo dulce</button>
        </div>`;
  const SONA_SHEET = `
  <!-- Asistente de pedidos con IA -->
  <section class="sheet" id="askSheet" role="dialog" aria-modal="true" aria-labelledby="askTitle">
    <div class="sheet__grab"></div>
    <div class="sheet__head">
      <h2 class="sheet__title" id="askTitle">${ASSISTANT} <small class="asktitle__sub">asistente de ${esc(CFG.nombre)}</small></h2>
      <button class="icon-btn" data-close aria-label="Cerrar"><i data-icon="close"></i></button>
    </div>
    <div class="sheet__body">
      <div class="askchat" id="askChat" aria-live="polite"></div>
    </div>
    <div class="sheet__foot">
      <button class="askcart" id="askCart" hidden>
        <span class="askcart__icon"><i data-icon="bag"></i></span>
        <span class="askcart__text" id="askCartText"></span>
        <span class="askcart__go">Confirmar en el carrito <i data-icon="arrowRight"></i></span>
      </button>
      <form class="askbar askbar--sm" id="askAgain" autocomplete="off">
        <label class="sr-only" for="askAgainInput">Escribir al asistente</label>
        <input class="askbar__input" id="askAgainInput" maxlength="300" enterkeyhint="send" placeholder="Escríbale a ${ASSISTANT}">
        <button class="askbar__send" aria-label="Enviar"><i data-icon="arrowRight"></i></button>
      </form>
    </div>
  </section>`;
  const SONA_FAB = `
  <!-- Botón flotante del asistente de IA -->
  <button class="askfab" id="askOpen" aria-label="Pregúntele a ${ASSISTANT}, el asistente"><span class="askfab__icon"><i data-icon="sparkle"></i></span><span class="askfab__label">Pregúntele a ${ASSISTANT}</span></button>`;
  const SONA_BACK = `
      <button type="button" class="backchat" id="backToChat" hidden><i data-icon="arrowRight"></i> Volver a la conversación</button>`;

  function mountSona() {
    if (sonaMounted) return;
    sonaMounted = true;
    document.body.classList.add('has-sona');
    const cta = $('.hero__cta');
    cta.insertAdjacentHTML('beforebegin', SONA_HERO);
    cta.style.setProperty('--i', 6);
    const ctaLink = cta.querySelector('a');
    ctaLink.className = 'btn btn--ghost btn--sm';
    ctaLink.innerHTML = 'Ver todo el menú <i data-icon="arrowDown"></i>';
    $('#toast').insertAdjacentHTML('beforebegin', SONA_SHEET + SONA_FAB);
    $('#cartLines').insertAdjacentHTML('beforebegin', SONA_BACK);
    hydrateIcons();
    const sheet = $('#askSheet');
    sheet.querySelector('[data-close]').addEventListener('click', () => { closeSheet(); clearChat(); }); // solo la X borra
    enableSwipe(sheet);
    $('#askBar').addEventListener('submit', e => {
      e.preventDefault();
      const input = $('#askInput');
      ask(input.value);
      input.value = '';
      input.blur();
    });
    $('#askAgain').addEventListener('submit', e => {
      e.preventDefault();
      const input = $('#askAgainInput');
      ask(input.value);
      input.value = '';
    });
    $('#askOpen').addEventListener('click', openAskSheet);
    $('#backToChat').addEventListener('click', openAskSheet);
    // Solo la X borra la conversación (tocar fuera, Esc o deslizar la cierran sin borrarla)
    $('#askCart').addEventListener('click', openCart);
    $('#askChips').addEventListener('click', e => {
      const chip = e.target.closest('[data-ask]');
      if (chip) ask(chip.dataset.ask);
    });
    $('#askChat').addEventListener('click', e => {
      const chip = e.target.closest('[data-ask]');
      if (chip) return ask(chip.dataset.ask);
      const unpick = e.target.closest('[data-unpick]');
      if (unpick) return pick(unpick.closest('.askopt'), -1);
      const option = e.target.closest('[data-pick]');
      if (option) return pick(option);
      if (e.target.closest('[data-go-cart]')) return openCart();
      const step = e.target.closest('[data-step]');
      if (step) {
        const group = step.closest('.askgroup');
        const qty = Math.max(1, Math.min(20, (Number(group.dataset.cant) || 1) + Number(step.dataset.step)));
        group.dataset.cant = qty;
        group.querySelector('.stepper__val').textContent = qty;
        paintGroup(group);
      }
    });
    $('#askChat').addEventListener('keydown', e => {
      const option = e.target.closest?.('.askopt');
      if (option && e.target === option && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); pick(option); }
    });
    runGhost();
    restoreChat();
    updateAskCart();
    onScroll();
  }

  // ---------- Inicio ----------
  // Textos de la marca desde js/config.js (nombre, lema y descripción de cada restaurante)
  function applyBrand() {
    const name = CFG.nombre;
    document.title = `${name} · Menú`;
    $('meta[name="description"]')?.setAttribute('content', `Menú digital de ${name}. Elige tus platos y pide desde tu mesa por WhatsApp.`);
    $('.topbar__logo')?.setAttribute('aria-label', `${name}, volver arriba`);
    $('#hero h1').textContent = name;
    $$('.hero__logo, .footer__logo').forEach(img => { img.alt = name; });
    if (CFG.lema) $('.hero__title').innerHTML = `${esc(CFG.lema)}${CFG.lemaScript ? ` <span class="script">${esc(CFG.lemaScript)}</span>` : ''}`;
    if (CFG.descripcion) $('.hero__sub').textContent = `${CFG.descripcion} Elige desde tu mesa y pide por WhatsApp.`;
    $('.footer__copy').innerHTML = `© <span id="year"></span> ${esc(name)}`;
  }

  function init() {
    applyBrand();
    hydrateIcons();
    paintTablePills();
    $('#heroImg').srcset = srcset(MENU.heroImg, [640, 960, 1400, 2000]);
    $('#heroImg').sizes = '100vw';
    $('#heroImg').src = photo(MENU.heroImg, 960);
    $('#infoAddress').textContent = CFG.direccion;
    $('#infoHours').textContent = CFG.horario;
    $('#year').textContent = new Date().getFullYear();
    measureTopbar();
    addEventListener('resize', measureTopbar);
    renderMarquee();
    renderFeatured();
    renderCategories();
    setupReveal();
    setupRail();
    refreshCart();
    onScroll();
    runSplash();
    checkAsk().then(() => { if (askAvailable) mountSona(); });
  }

  init();
})();
