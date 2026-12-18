// שכבת נתונים: Supabase בזמן אמת, או מצב מקומי (localStorage + BroadcastChannel) לבדיקות.
(function () {
  const C = window.BAR_CONFIG || {};
  const DEFAULT_PIN = '1912';
  const P = (id, name, cat, price, stock, mix, sort, cup) => ({ id, name, cat, price, stock, mix: !!mix, hide: false, sort, cup: cup || null });
  const SEED_P = [
    P('gs', 'גולדסטאר', 'בירות', 18, 54, 0, 1, 'cold'), P('mk', 'מלכה', 'בירות', 22, 36, 0, 2, 'cold'), P('sg', 'סנגריה מלבק', 'סנגריה', 26, 38, 0, 3, 'hot'), P('ww', 'יין לבן סידד', 'יין', 25, 15, 0, 3, 'cold'), P('wr', 'יין אדום מלבק', 'יין', 25, 15, 0, 3, 'cold'),
    P('mv', 'וודקה', 'מיקסים', 30, 35, 1, 4, 'cold'), P('mg', 'ג׳ין', 'מיקסים', 30, 23, 1, 5, 'cold'), P('ma', 'ערק', 'מיקסים', 30, 33, 1, 6, 'cold'),
    P('mj', 'ג׳ים בים', 'מיקסים', 30, 25, 1, 7, 'cold'), P('mc', 'קמפרי', 'מיקסים', 30, 8, 1, 8, 'cold'), P('mt', 'טקילה', 'מיקסים', 30, 0, 1, 8, 'cold'),
    P('cv', 'צ׳ייסר וודקה', 'צ׳ייסרים', 12, 13, 0, 9, 'shot'), P('cg', 'צ׳ייסר ג׳ין', 'צ׳ייסרים', 12, 8, 0, 10, 'shot'), P('ca', 'צ׳ייסר ערק', 'צ׳ייסרים', 12, 12, 0, 11, 'shot'),
    P('cj', 'צ׳ייסר ג׳ים בים', 'צ׳ייסרים', 12, 9, 0, 11, 'shot'), P('cc', 'צ׳ייסר קמפרי', 'צ׳ייסרים', 12, 3, 0, 11, 'shot'), P('ct', 'צ׳ייסר טקילה', 'צ׳ייסרים', 12, 0, 0, 11, 'shot'),
    P('nn', 'נאצ׳וס', 'מנצ׳יז', 10, 25, 0, 40, 'bowl_l'), P('np', 'פיצוחי מנצ׳יז', 'מנצ׳יז', 8, 25, 0, 41, 'bowl_s')
  ];
  // בקבוקים משותפים: מיקס 60 מ״ל וצ׳ייסר 30 מ״ל של אותו אלכוהול יורדים מאותו מאגר (במ״ל)
  const SEED_S = [['vodka', 'וודקה', 2490], ['gin', 'ג׳ין', 1620], ['arak', 'ערק', 2340], ['jim', 'ג׳ים בים', 1770], ['campari', 'קמפרי', 570], ['tequila', 'טקילה', 0]].map(([id, name, ml], i) => ({ id, name, ml, sort: i + 1 }));
  const LINK = { mv: ['vodka', 60], cv: ['vodka', 30], mg: ['gin', 60], cg: ['gin', 30], ma: ['arak', 60], ca: ['arak', 30], mj: ['jim', 60], cj: ['jim', 30], mc: ['campari', 60], cc: ['campari', 30], mt: ['tequila', 60], ct: ['tequila', 30] };
  SEED_P.forEach(p => { if (LINK[p.id]) Object.assign(p, { src: LINK[p.id][0], ml: LINK[p.id][1] }); });
  // מלאי מחושב: שתייה קלה = מלאי המיקסר (0 אם אין מחיר, או שהמיקסר מוסתר או נמחק); בקבוק משותף = מ״ל שנשארו חלקי מ״ל למנה
  const linkSoft = (products, mixers, spirits) => products.map(p => {
    if (p.src) { const s = (spirits || []).find(x => x.id === p.src); return Object.assign({}, p, { stock: s && p.ml > 0 ? Math.floor(s.ml / p.ml) : 0 }); }
    if (!p.zsrc) return p; const z = mixers.find(x => x.id === p.zsrc);
    return Object.assign({}, p, { stock: p.price > 0 && z && !z.hide ? z.stock : 0 });
  });
  const SEED_C = [{ id: 'shot', name: 'צ׳ייסר', stock: 45, sort: 1 }, { id: 'cold', name: 'קר', stock: 300, sort: 2 }, { id: 'hot', name: 'חם', stock: 0, sort: 3 },
    { id: 'bowl_s', name: 'קערה קטנה', stock: 45, sort: 4 }, { id: 'bowl_l', name: 'קערה גדולה', stock: 25, sort: 5 }];
  const SEED_Z = ['קולה', 'זירו', 'סודה', 'טוניק', 'מיץ תפוזים', 'חמוציות', 'לימונדה'].map((name, i) => ({ id: 'z' + i, name, stock: [30, 30, 30, 30, 50, 30, 30][i], hide: false, sort: i }));
  // שתייה קלה: שורה לכל מיקסר, מקושרת אליו (zsrc). מחיר 0 = אזל
  SEED_Z.forEach(z => SEED_P.push(Object.assign(P('s_' + z.id, z.name, 'שתייה קלה', 8, 0, 0, 20 + z.sort, 'cold'), { zsrc: z.id })));
  const SEED_PRIV = { costs: { gs: 5, mk: 9, sg: 5.4, mv: 4.4, mg: 6.9, ma: 5, mj: 9, mc: 8.1, ww: 6, wr: 6, cv: 2.7, cg: 2.7, ca: 2.7, cj: 2.7, cc: 2.7, nn: 3, np: 2.5 }, cupCosts: { shot: 0.13, cold: 0.2, bowl_s: 0.3, bowl_l: 0.6 }, mixCosts: { z0: 1, z1: 1, z2: 0.5, z3: 1, z4: 1.5, z5: 1.8, z6: 1.2 }, calc: { vat: 18, share: 20, staff: 800, proj: 300, mode: 'proj' } };
  const MSG = {
    closed: 'הבר סגור כרגע להזמנות', sold_out: 'לא נשאר מספיק במלאי', bad_pin: 'PIN שגוי', locked: 'יותר מדי ניסיונות. נסו שוב בעוד כמה דקות',
    bad_items: 'ההזמנה ריקה', bad_qty: 'כמות לא תקינה', bad_option: 'צריך לבחור מיקסר', unknown_product: 'משקה לא זמין',
    not_found: 'הזמנה לא נמצאה', cancelled: 'ההזמנה בוטלה', paid: 'ההזמנה שולמה: קודם לבטל את התשלום', bad_method: 'אמצעי תשלום לא תקין',
    bad_new_pin: 'PIN חדש: 4 עד 8 ספרות', bad_input: 'ערך לא תקין'
  };
  function mkErr(r) {
    let m = MSG[r.error] || r.error || 'שגיאה';
    if (r.error === 'sold_out' && r.item) m = r.item + ': ' + (r.left > 0 ? 'נשארו רק ' + r.left : 'אזל');
    const e = new Error(m); e.code = r.error; return e;
  }
  const sorted = a => a.slice().sort((x, y) => x.sort - y.sort);

  // ---------- מצב מקומי ----------
  function LocalDB() {
    const KEY = 'mendo_bar_local_v2';
    const bc = 'BroadcastChannel' in window ? new BroadcastChannel(KEY) : null;
    const subs = new Set(); const emit = () => subs.forEach(f => f());
    if (bc) bc.onmessage = emit;
    const clone = o => JSON.parse(JSON.stringify(o));
    function read() {
      let d = null; try { d = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
      if (!d) { d = { products: clone(SEED_P), mixers: clone(SEED_Z), settings: { is_open: true, bit_phone: '', bit_link: '' }, priv: clone(SEED_PRIV), pin: DEFAULT_PIN, orders: [], seq: 100, fails: [] }; save(d); }
      if (!d.cups) d.cups = clone(SEED_C);
      if (!d.spirits) { d.spirits = clone(SEED_S); d.products.forEach(p => { if (LINK[p.id] && !p.src) Object.assign(p, { src: LINK[p.id][0], ml: LINK[p.id][1] }); }); }
      SEED_P.filter(p => p.zsrc && !d.products.some(x => x.id === p.id)).forEach(p => d.products.push(clone(p)));
      SEED_C.forEach(c => { if (!d.cups.some(x => x.id === c.id)) d.cups.push(clone(c)); });
      return d;
    }
    function save(d, notify) { localStorage.setItem(KEY, JSON.stringify(d)); if (notify) { emit(); bc && bc.postMessage(1); } }
    const fail = code => { throw mkErr({ error: code }); };
    function pinOk(d, pin) {
      const now = Date.now(); d.fails = d.fails.filter(t => now - t < 10 * 60e3);
      if (d.fails.length >= 20) { save(d); fail('locked'); }
      if (String(pin) === d.pin) return;
      d.fails.push(now); save(d); fail('bad_pin');
    }
    function restock(d, o, sign) {
      o.items.forEach(it => {
        const p0 = d.products.find(x => x.id === it.pid) || {};
        const p = !p0.zsrc && !p0.src && p0.id ? p0 : null; if (p) p.stock = Math.max(0, p.stock + sign * it.qty);
        const src = it.src || p0.src, ml = it.ml || p0.ml, s = src && d.spirits.find(x => x.id === src); if (s) s.ml = Math.max(0, s.ml + sign * it.qty * ml);
        const z = it.zid && d.mixers.find(x => x.id === it.zid); if (z) z.stock = Math.max(0, z.stock + sign * it.qty);
        const c = it.cup && d.cups.find(x => x.id === it.cup); if (c) c.stock = Math.max(0, c.stock + sign * it.qty);
      });
    }
    const bar = fn => async (pin, ...a) => { const d = read(); pinOk(d, pin); const r = fn(d, ...a); save(d, true); return r || { ok: true }; };
    const ord = fn => bar((d, id, ...a) => { const o = d.orders.find(x => x.id === id); if (!o) fail('not_found'); fn(d, o, ...a); });
    return {
      mode: 'local',
      async load() { const d = read(); return { products: linkSoft(sorted(d.products), d.mixers, d.spirits), mixers: sorted(d.mixers), cups: sorted(d.cups), spirits: sorted(d.spirits), settings: d.settings }; },
      async listOrders() { return read().orders.slice().reverse(); },
      async getOrder(id) { return read().orders.find(o => o.id === id) || null; },
      async placeOrder(items, method) {
        const d = read();
        if (!d.settings.is_open) fail('closed');
        if (!['cash', 'bit'].includes(method)) fail('bad_method');
        if (!Array.isArray(items) || !items.length || items.length > 40) fail('bad_items');
        const needP = {}, needZ = {}, needS = {}, out = []; let total = 0;
        for (const it of items) {
          const p = d.products.find(x => x.id === it.pid && !x.hide); if (!p) fail('unknown_product');
          const q = parseInt(it.qty, 10); if (!(q >= 1 && q <= 30)) fail('bad_qty');
          let z = null;
          if (p.mix) { z = d.mixers.find(x => x.id === it.zid && !x.hide); if (!z) fail('bad_option'); }
          else if (it.zid) fail('bad_option');
          if (p.zsrc) { z = d.mixers.find(x => x.id === p.zsrc && !x.hide); if (!(p.price > 0) || !z) throw mkErr({ error: 'sold_out', item: p.name, left: 0 }); }
          if (p.src) {
            const s = d.spirits.find(x => x.id === p.src); if (!s || !(p.ml > 0)) throw mkErr({ error: 'sold_out', item: p.name, left: 0 });
            needS[s.id] = (needS[s.id] || 0) + q * p.ml; if (needS[s.id] > s.ml) throw mkErr({ error: 'sold_out', item: p.name, left: Math.floor((s.ml - needS[s.id] + q * p.ml) / p.ml) });
          }
          needP[p.id] = (needP[p.id] || 0) + q; if (!p.zsrc && !p.src && needP[p.id] > p.stock) throw mkErr({ error: 'sold_out', item: p.name, left: p.stock });
          if (z) { needZ[z.id] = (needZ[z.id] || 0) + q; if (needZ[z.id] > z.stock) throw mkErr({ error: 'sold_out', item: z.name, left: z.stock }); }
          total += q * p.price;
          out.push({ pid: p.id, zid: z ? z.id : null, name: p.name + (z && !p.zsrc ? ' ' + z.name : ''), qty: q, price: p.price, cup: p.cup || null, src: p.src || null, ml: p.ml || null });
        }
        const o = { id: 'L' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), number: ++d.seq, items: out, total,
          requested_method: method, paid_method: null, created_at: new Date().toISOString(), paid_at: null, served_at: null, cancelled_at: null };
        d.orders.push(o); save(d, true);
        return { ok: true, id: o.id, number: o.number, total };
      },
      subscribe(cb) { subs.add(cb); return () => subs.delete(cb); },
      bar: {
        async check(pin) { const d = read(); pinOk(d, pin); d.fails = []; save(d); return { ok: true, default_pin: d.pin === DEFAULT_PIN }; },
        setPaid: ord((d, o, m) => {
          if (o.cancelled_at) fail('cancelled');
          if (m == null) { if (o.paid_method) { restock(d, o, 1); o.paid_method = null; o.paid_at = null; } return; }
          if (!['cash', 'bit'].includes(m)) fail('bad_method');
          if (!o.paid_method) { restock(d, o, -1); o.paid_at = new Date().toISOString(); }
          o.paid_method = m;
        }),
        setServed: ord((d, o, s) => { o.served_at = s ? new Date().toISOString() : null; }),
        cancel: ord((d, o, c) => { if (c && o.paid_method) fail('paid'); o.cancelled_at = c ? new Date().toISOString() : null; }),
        saveProduct: bar((d, p) => {
          if (!p.name || !(p.price >= 0) || !(p.stock >= 0)) fail('bad_input');
          const x = d.products.find(y => y.id === p.id);
          const v = { id: p.id, name: p.name, cat: p.cat || 'אחר', price: p.price, stock: p.stock, mix: !!p.mix, hide: !!p.hide, sort: p.sort != null ? p.sort : d.products.length + 1, cup: p.cup || null };
          x ? Object.assign(x, v) : d.products.push(v);
        }),
        deleteProduct: bar((d, id) => { d.products = d.products.filter(x => x.id !== id); }),
        saveMixer: bar((d, z) => {
          if (!z.name || !(z.stock >= 0)) fail('bad_input');
          const x = d.mixers.find(y => y.id === z.id);
          const v = { id: z.id, name: z.name, stock: z.stock, hide: !!z.hide, sort: z.sort != null ? z.sort : d.mixers.length + 1 };
          x ? Object.assign(x, v) : d.mixers.push(v);
        }),
        deleteMixer: bar((d, id) => { d.mixers = d.mixers.filter(x => x.id !== id); }),
        saveCup: bar((d, c) => { const x = d.cups.find(y => y.id === c.id); if (!x || !(c.stock >= 0)) fail('bad_input'); x.stock = c.stock; }),
        saveSpirit: bar((d, s) => { const x = d.spirits.find(y => y.id === s.id); if (!x || !(s.ml >= 0)) fail('bad_input'); x.ml = Math.round(s.ml); }),
        updateSettings: bar((d, s) => { Object.assign(d.settings, s); }),
        async getPrivate(pin) { const d = read(); pinOk(d, pin); return d.priv; },
        savePrivate: bar((d, v) => { d.priv = v; }),
        changePin: bar((d, np) => { if (!/^\d{4,8}$/.test(np)) fail('bad_new_pin'); d.pin = np; }),
        resetOrders: bar(d => { d.orders = []; d.seq = 100; })
      }
    };
  }

  // ---------- Supabase ----------
  function SupaDB() {
    const sb = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY, { auth: { persistSession: false } });
    async function q(p) { const { data, error } = await p; if (error) throw new Error(error.message); return data; }
    async function rpc(fn, args) { const data = await q(sb.rpc(fn, args)); if (data && data.ok === false) throw mkErr(data); return data; }
    return {
      mode: 'supabase',
      async load() {
        const [products, mixers, settings, cups, spirits] = await Promise.all([q(sb.from('products').select('*').order('sort')), q(sb.from('mixers').select('*').order('sort')),
          q(sb.from('settings').select('*').eq('id', 1).single()), q(sb.from('cups').select('*').order('sort')).catch(() => []), q(sb.from('spirits').select('*').order('sort')).catch(() => [])]);
        return { products: linkSoft(products, mixers, spirits), mixers, settings, cups, spirits };
      },
      listOrders: () => q(sb.from('orders').select('*').order('created_at', { ascending: false }).limit(3000)),
      getOrder: id => q(sb.from('orders').select('*').eq('id', id).maybeSingle()),
      placeOrder: (items, method) => rpc('place_order', { p_items: items, p_method: method }),
      subscribe(cb, opts = {}) {
        let ch = sb.channel('c' + Math.random().toString(36).slice(2));
        const on = (table, filter) => { ch = ch.on('postgres_changes', Object.assign({ event: '*', schema: 'public', table }, filter ? { filter } : {}), () => cb(table)); };
        on('products'); on('mixers'); on('settings'); on('cups'); on('spirits');
        if (opts.allOrders) on('orders'); else if (opts.orderId) on('orders', 'id=eq.' + opts.orderId);
        ch.subscribe();
        return () => sb.removeChannel(ch);
      },
      bar: {
        check: pin => rpc('bar_check', { p_pin: pin }),
        setPaid: (pin, id, m) => rpc('bar_set_paid', { p_pin: pin, p_id: id, p_method: m }),
        setServed: (pin, id, s) => rpc('bar_set_served', { p_pin: pin, p_id: id, p_served: s }),
        cancel: (pin, id, c) => rpc('bar_cancel', { p_pin: pin, p_id: id, p_cancel: c }),
        saveProduct: (pin, p) => rpc('bar_save_product', { p_pin: pin, p: p }),
        deleteProduct: (pin, id) => rpc('bar_delete_product', { p_pin: pin, p_id: id }),
        saveMixer: (pin, z) => rpc('bar_save_mixer', { p_pin: pin, z: z }),
        deleteMixer: (pin, id) => rpc('bar_delete_mixer', { p_pin: pin, p_id: id }),
        saveCup: (pin, c) => rpc('bar_save_cup', { p_pin: pin, c: c }),
        saveSpirit: (pin, s) => rpc('bar_save_spirit', { p_pin: pin, s: s }),
        updateSettings: (pin, s) => rpc('bar_update_settings', { p_pin: pin, s: s }),
        getPrivate: async pin => (await rpc('bar_get_private', { p_pin: pin })).data,
        savePrivate: (pin, v) => rpc('bar_save_private', { p_pin: pin, v: v }),
        changePin: (pin, np) => rpc('bar_change_pin', { p_pin: pin, p_new: np }),
        resetOrders: pin => rpc('bar_reset_orders', { p_pin: pin })
      }
    };
  }

  window.DB = C.SUPABASE_URL && window.supabase ? SupaDB() : LocalDB();
  window.DB.DEFAULT_PIN = DEFAULT_PIN;
})();

// עזרים משותפים
window.U = {
  esc: s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
  ils: n => Math.round(n || 0).toLocaleString('he-IL') + ' ₪',
  time: iso => iso ? new Date(iso).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' }) : '',
  fmtPhone: b => String(b || '').replace(/\D/g, '').replace(/^(\d{3})(\d+)/, '$1-$2'),
  toast(msg, bad) {
    let t = document.getElementById('toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); }
    t.textContent = msg; t.className = 'show' + (bad ? ' bad' : ''); clearTimeout(t._h); t._h = setTimeout(() => (t.className = ''), 2200);
  },
  async copy(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) {
      const a = document.createElement('textarea'); a.value = text; a.style.position = 'fixed'; a.style.opacity = '0'; document.body.appendChild(a); a.select();
      let ok = false; try { ok = document.execCommand('copy'); } catch (e2) {} a.remove(); return ok;
    }
  },
  // ערכת צבעים: לפי הטלפון, עם כפתור שמש/ירח שנשמר במכשיר
  SUN: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  MOON: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/></svg>',
  theme(btn) {
    const pref = localStorage.getItem('mendo_theme') || 'auto';
    const dark = pref === 'auto' ? !matchMedia('(prefers-color-scheme: light)').matches : pref === 'coal';
    document.body.dataset.th = dark ? 'coal' : 'light';
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#121214' : '#f6f1e7');
    if (btn) { btn.innerHTML = dark ? U.SUN : U.MOON; btn.setAttribute('aria-label', dark ? 'מעבר למצב בהיר' : 'מעבר למצב כהה'); }
  },
  initTheme(btn) {
    U.theme(btn);
    btn.addEventListener('click', () => { localStorage.setItem('mendo_theme', document.body.dataset.th === 'coal' ? 'light' : 'coal'); U.theme(btn); });
    matchMedia('(prefers-color-scheme: light)').addEventListener?.('change', () => U.theme(btn));
  }
};
