// Persistencia del prototipo (localStorage). En producción esto pasa a una API.
window.CasonaStore = (() => {
  const KEYS = { tables: 'casona.mesas', settings: 'casona.ajustes', menu: 'casona.menu' };

  const read = (key, fallback) => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  };

  const write = (key, value) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  };

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  const sampleTables = () => [
    ...[1, 2, 3, 4, 5, 6].map(n => ({ numero: String(n), zona: 'Salón', capacidad: n % 3 === 0 ? 6 : 4 })),
    ...[7, 8].map(n => ({ numero: String(n), zona: 'Terraza', capacidad: 4 })),
    { numero: '9', zona: 'Segundo piso', capacidad: 8 }
  ].map(t => ({ id: uid(), ...t }));

  const sortTables = list =>
    [...list].sort((a, b) => a.numero.localeCompare(b.numero, 'es', { numeric: true }));

  // Completa los campos que pueden faltar (productos nuevos o datos antiguos).
  const normalizeMenu = menu => ({
    heroImg: menu.heroImg || '',
    categories: menu.categories.map(c => ({ id: String(c.id), name: String(c.name || ''), desc: String(c.desc || '') })),
    items: menu.items.map(i => ({
      ...i,
      price: Number(i.price) || 0,
      img: i.img || '',
      desc: i.desc || '',
      tags: Array.isArray(i.tags) ? i.tags : [],
      featured: Boolean(i.featured),
      available: i.available !== false
    }))
  });

  // Textos de ayuda según la categoría del producto (nombre de la categoría, sin tildes)
  const HINTS = [
    { re: /hamburgu/, note: 'Ej.: sin cebolla, salsa aparte…', name: 'Ej.: Hamburguesa doble', desc: 'Carne, pan, queso, salsas y acompañantes…', tags: 'Ej.: Nueva, Más pedida', ai: 'Ej.: Hamburguesa doble con tocineta y queso azul a 26 mil, que salga en favoritos' },
    { re: /perro|sandwich|sándwich/, note: 'Ej.: sin cebolla, salsa aparte…', name: 'Ej.: Perro especial', desc: 'Salchicha, queso, papitas y salsas…', tags: 'Ej.: Clásico, Picante', ai: 'Ej.: Perro con queso gratinado y papitas a 14 mil' },
    { re: /pizza/, note: 'Ej.: sin aceituna, masa delgada…', name: 'Ej.: Pizza hawaiana', desc: 'Ingredientes, tamaño y tipo de masa…', tags: 'Ej.: Vegetariana, Picante', ai: 'Ej.: Pizza hawaiana personal con jamón y piña a 23 mil' },
    { re: /pollo|alita|apanad/, note: 'Ej.: salsa aparte, poco picante…', name: 'Ej.: Alitas BBQ x8', desc: 'Cantidad, salsa y acompañantes…', tags: 'Ej.: Picante, Para compartir', ai: 'Ej.: Alitas picantes x8 con papas a 23 mil' },
    { re: /compartir|picada/, note: 'Ej.: sin cebolla, para 3 personas…', name: 'Ej.: Picada para 4', desc: 'Lo que incluye y para cuántas personas…', tags: 'Ej.: Para compartir', ai: 'Ej.: Picada para cuatro personas a 45 mil' },
    { re: /bebida|jugo|limonada|malteada|gaseosa|soda|cafe|café/, note: 'Ej.: sin azúcar, con poco hielo…', name: 'Ej.: Jugo de mora', desc: 'Sabor, en agua o en leche, tamaño…', tags: 'Ej.: Natural, Sin azúcar', ai: 'Ej.: Jugo de mango natural en agua a 7 mil' },
    { re: /postre|dulce|helado/, note: 'Ej.: sin nueces, poca crema…', name: 'Ej.: Brownie con helado', desc: 'Ingredientes y acompañantes…', tags: 'Ej.: Caliente, Para compartir', ai: 'Ej.: Brownie tibio con helado de vainilla a 11 mil' }
  ];
  const DEFAULT_HINT = { note: 'Ej.: sin cebolla, poca salsa…', name: 'Ej.: Nombre del producto', desc: 'Ingredientes, tamaño, acompañantes…', tags: 'Ej.: Nueva, Picante', ai: 'Ej.: Describa el producto, su precio y si va en favoritos' };
  const hintsFor = categoryName => {
    const key = String(categoryName || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    return HINTS.find(h => h.re.test(key)) || DEFAULT_HINT;
  };

  const defaultMenuUrl = () => new URL('index.html', location.href).href.split('?')[0];

  return {
    read,
    write,
    uid,
    sortTables,
    defaultMenuUrl,
    hintsFor,

    getSettings() {
      const cfg = window.CASONA_CONFIG || {};
      return { whatsapp: cfg.whatsapp, menuUrl: '', ...read(KEYS.settings, {}) };
    },
    saveSettings(settings) {
      return write(KEYS.settings, settings);
    },

    getTables() {
      const saved = read(KEYS.tables, null);
      if (Array.isArray(saved)) return sortTables(saved);
      const seed = sampleTables();
      write(KEYS.tables, seed);
      return sortTables(seed);
    },
    saveTables(list) {
      return write(KEYS.tables, sortTables(list));
    },
    resetTables() {
      const seed = sampleTables();
      write(KEYS.tables, seed);
      return sortTables(seed);
    },

    // Carta: la editada en el panel o, si no hay, la de menu-data.js.
    getMenu() {
      const saved = read(KEYS.menu, null);
      const menu = saved && Array.isArray(saved.categories) && Array.isArray(saved.items)
        ? saved
        : JSON.parse(JSON.stringify(window.CASONA_MENU || { categories: [], items: [] }));
      return normalizeMenu(menu);
    },
    saveMenu(menu) {
      return write(KEYS.menu, menu);
    },
    resetMenu() {
      try { localStorage.removeItem(KEYS.menu); } catch { /* sin almacenamiento */ }
      return this.getMenu();
    },

    // URL que va dentro del QR de cada mesa.
    tableUrl(table, settings = this.getSettings()) {
      let url;
      try {
        url = new URL(settings.menuUrl || defaultMenuUrl());
      } catch {
        url = new URL(defaultMenuUrl());
      }
      url.searchParams.set('mesa', table.numero);
      if (table.zona) url.searchParams.set('zona', table.zona);
      return url.href;
    }
  };
})();
