// ניהול: PIN, הזמנות בזמן אמת, תפריט ומלאי, מיקסרים, מחשבון רווח, סיכום, ביט והגדרות
(function () {
  const { esc, ils, time, toast } = U;
  const $ = s => document.querySelector(s);
  let pin = localStorage.getItem('mendo_pin') || '', defaultPin = false, typed = '';
  let tab = 'o', filt = 'open', search = '', sound = localStorage.getItem('mendo_sound') !== '0';
  let menu = [], mixers = [], cups = [], spirits = [], settings = {}, orders = [], known = null;
  const normPriv = p => { p = p || {}; ['costs', 'cupCosts', 'mixCosts', 'buy', 'adj'].forEach(k => { p[k] = p[k] || {}; }); p.cats = Array.isArray(p.cats) ? p.cats : []; p.gifts = Array.isArray(p.gifts) ? p.gifts : []; p.close = Array.isArray(p.close) ? p.close : []; p.calc = Object.assign({ vat: 18, share: 20, staff: 800, proj: 300, mode: 'proj' }, p.calc); delete p.calc.fix; return p; };
  let priv = normPriv();
  const CUP = { shot: 'כוס צ׳ייסר', cold: 'כוס קר', hot: 'כוס חם', bowl_s: 'קערה קטנה', bowl_l: 'קערה גדולה' };
  const isBowl = id => /^bowl/.test(id || '');
  const fill = v => !(v > 0) ? ' <span style="color:var(--acc);font-weight:700">· למלא</span>' : '';
  // עלות כוס למשקה: לפי הכוס ששמורה בהזמנה, ואם אין (הזמנה ישנה) לפי הכוס של המשקה היום
  const cupOf = (pid, it) => it && 'cup' in it ? it.cup : ((menu.find(m => m.id === pid) || {}).cup || null);
  const cupCost = c => c ? (priv.cupCosts[c] || 0) : 0;
  // עלות מנה: שתייה קלה לוקחת את עלות המיקסר שלה
  const unitCost = pid => { const m = menu.find(x => x.id === pid); return m && m.zsrc ? (priv.mixCosts[m.zsrc] || 0) : (priv.costs[pid] || 0); };
  const mixName = id => (mixers.find(z => z.id === id) || {}).name || 'נמחק';
  const srcName = id => (spirits.find(s => s.id === id) || {}).name || 'נמחק';
  const r2 = n => Math.round(n * 100) / 100;
  // פריט שיש לו קנייה: המלאי והעלות מחושבים מהקניות ולא נערכים ידנית
  // קנייה = כמה שורות (גדלים שונים, פחיות ובקבוקים). קניות ישנות בלי lines נקראות כשורה אחת
  const BL = b => !b ? [] : b.lines ? b.lines : b.n ? [b] : [], tN = b => BL(b).reduce((a, l) => a + (l.n || 0), 0);
  const bought = k => tN(priv.buy[k]) > 0;
  const lockP = m => bought(m.src ? 's:' + m.src : 'p:' + m.id);
  const auto = ' <span class="note">· מהקניות</span>';
  // קטגוריות: לפי סדר המשקאות, ועוד קטגוריות חדשות שעוד ריקות
  const catList = () => [...new Set([...menu.map(m => m.cat), ...priv.cats])];

  // ---------- PIN ----------
  function pinView() {
    $('#view').innerHTML = `<div class="pinpad"><p class="note">קוד ניהול</p><div class="dots">${[0, 1, 2, 3].map(i => `<i class="${typed.length > i ? 'f' : ''}"></i>`).join('')}${typed.length > 4 ? `<span>+${typed.length - 4}</span>` : ''}</div>
      <div class="keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-k="${n}">${n}</button>`).join('')}<button data-k="del" aria-label="מחיקה">⌫</button><button data-k="0">0</button><button data-k="ok" class="ok" aria-label="כניסה">✓</button></div></div>`;
  }
  async function tryPin(p) {
    try {
      const r = await DB.bar.check(p); pin = p; defaultPin = !!r.default_pin; localStorage.setItem('mendo_pin', p); typed = '';
      priv = normPriv(await DB.bar.getPrivate(p)); await start();
    } catch (e) { typed = ''; pin = ''; localStorage.removeItem('mendo_pin'); pinView(); toast(e.message, true); }
  }

  // ---------- נתונים ----------
  let busy = false, again = false;
  async function refresh() {
    if (busy) { again = true; return; } busy = true;
    try {
      const [d, o, pv] = await Promise.all([DB.load(), DB.listOrders(), DB.bar.getPrivate(pin).catch(() => null)]);
      if (pv && !saving) priv = normPriv(pv);
      menu = d.products; mixers = d.mixers; cups = d.cups || []; spirits = d.spirits || []; settings = d.settings; orders = o;
      if (known && sound && orders.some(x => !known.has(x.id))) beep();
      known = new Set(orders.map(x => x.id));
      const ae = document.activeElement;
      if (!(ae && (ae.tagName === 'INPUT' || ae.tagName === 'SELECT') && ae.id !== 'q')) render();
    } catch (e) { toast('בעיית חיבור: ' + e.message, true); }
    busy = false; if (again) { again = false; refresh(); }
  }
  async function act(fn, msg) {
    let ok = true;
    try { await fn(); if (msg) toast(msg); } catch (e) { ok = false;
      toast(e.message, true);
      if (e.code === 'bad_pin') { pin = ''; localStorage.removeItem('mendo_pin'); pinView(); return false; }
    }
    document.activeElement && document.activeElement.blur && document.activeElement.blur();
    await refresh(); return ok;
  }
  let ctx;
  function beep() {
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      [0, .18].forEach(t => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = 880; o.connect(g); g.connect(ctx.destination);
        g.gain.setValueAtTime(.25, ctx.currentTime + t); g.gain.exponentialRampToValueAtTime(.001, ctx.currentTime + t + .15); o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + .16); });
      navigator.vibrate && navigator.vibrate(150);
    } catch (e) {}
  }

  // ---------- תצוגה ----------
  const desc = o => o.items.map(i => `<b style="font-size:15px">${i.qty}×</b> ${esc(i.name)}`).join(' · ');
  const paidOrders = () => orders.filter(o => o.paid_method && !o.cancelled_at);
  function oCard(o) {
    const want = o.requested_method; let a;
    if (o.cancelled_at) a = `<button class="sm" data-uncx="${o.id}">שחזור</button>`;
    else if (!o.paid_method) a = `<button class="cash ${want === 'cash' ? 'want' : ''}" data-paid="cash" data-id="${o.id}">שולם במזומן</button><button class="bitb ${want === 'bit' ? 'want' : ''}" data-paid="bit" data-id="${o.id}">שולם בביט</button><button class="sm" data-cx="${o.id}">ביטול</button>`;
    else a = (o.served_at ? `<button class="sm" data-srv="0" data-id="${o.id}">החזרה לפתוחות</button>` : `<button data-srv="1" data-id="${o.id}">הוגש</button>`) + `<button class="sm" data-paid="" data-id="${o.id}">ביטול תשלום</button>`;
    const st = o.cancelled_at ? 'בוטלה' : o.paid_method ? 'שולם ב' + (o.paid_method === 'bit' ? 'ביט' : 'מזומן') + (o.served_at ? ' · הוגש' : '') : 'רוצה לשלם ב' + (want === 'bit' ? 'ביט' : 'מזומן');
    return `<div class="o${o.paid_method && !o.served_at ? ' paid' : ''}${o.served_at || o.cancelled_at ? ' dim' : ''}"><b>#${o.number}</b> · ${o.total} ₪ · <span class="note">${st} · ${time(o.created_at)}</span><div class="t">${desc(o)}</div><div class="acts">${a}</div></div>`;
  }
  function ordersView() {
    let list = filt === 'open' ? orders.filter(o => !o.cancelled_at && !o.served_at).reverse() : orders;
    if (search) list = orders.filter(o => String(o.number).includes(search));
    return `<div class="tabs"><button class="chip${filt === 'open' ? ' on' : ''}" data-f="open">פתוחות</button><button class="chip${filt === 'all' ? ' on' : ''}" data-f="all">כל ההזמנות</button>
      <input id="q" inputmode="numeric" placeholder="חיפוש מספר" value="${esc(search)}" style="max-width:150px;min-height:40px;padding:6px 10px"></div>
      <div class="ogrid">${list.map(oCard).join('')}</div>${list.length ? '' : `<p class="note">${search ? 'אין הזמנה עם המספר הזה' : 'אין הזמנות פתוחות'}</p>`}`;
  }
  const stepper = (attr, val) => `<div class="stk"><button class="x" data-${attr}="-1" aria-label="פחות">−</button><input type="number" inputmode="numeric" value="${val}" data-${attr}v="1"><button class="x" data-${attr}="1" aria-label="עוד">+</button></div>`;
  // ייבוא מקובץ: שם + מחיר מכירה (ועלות למנה, רק לפריט שלא נקנה). קודם תצוגה מקדימה, ואז עדכון
  let imp = null;
  const nrm = x => String(x || '').replace(/["'׳״()\-–_.]/g, ' ').replace(/מיקס|בקבוק|פחית|\d+\s*(מ ל|ל|מל)\b/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  const numv = x => { const v = parseFloat(String(x || '').replace(/[^\d.]/g, '')); return v > 0 ? v : null; };
  function cellsOf(txt) {
    const rows = txt.split(/\r?\n/).map(l => l.trim()).filter(Boolean); if (!rows.length) return null;
    const dl = ['\t', '|', ';', ','].find(d => rows[0].includes(d)) || ',';
    const cells = rows.map(l => l.split(dl).map(c => c.trim().replace(/^"|"$/g, ''))).filter(r => !r.every(c => /^[-: ]*$/.test(c)));
    return { cells, h: cells[0], hasH: cells[0].every(c => numv(c) == null) };
  }
  function parseImp(txt) {
    const T = cellsOf(txt); if (!T) return { ok: [], miss: [] }; const { cells, h, hasH } = T;
    const col = re => hasH ? h.findIndex(c => re.test(c)) : -1;
    let ni = col(/שם|משקה|מוצר|פריט/), pi = col(/מכירה/), ci = col(/עלות/);
    if (pi < 0) pi = hasH ? h.findIndex((c, i) => /מחיר/.test(c) && i !== ci) : -1;
    if (ni < 0) ni = 0; if (pi < 0) pi = (cells[hasH ? 1 : 0] || []).findIndex((c, i) => i !== ni && i !== ci && numv(c) != null);
    const ok = [], miss = [];
    for (const r of cells.slice(hasH ? 1 : 0)) { const nm = r[ni], k = nrm(nm); if (!k) continue;
      let ms = menu.filter(m => nrm(m.name) === k); if (ms.length !== 1) ms = menu.filter(m => nrm(m.name).includes(k) || k.includes(nrm(m.name)));
      const price = pi >= 0 ? numv(r[pi]) : null, cost = ci >= 0 ? numv(r[ci]) : null;
      if (ms.length === 1 && (price || cost)) ok.push({ m: ms[0], nm, price, cost: cost && !lockP(ms[0]) ? cost : null, lock: cost && lockP(ms[0]) }); else miss.push(nm); }
    return { ok, miss };
  }
  function impCard() {
    const t = imp ? (imp.ok.length ? `<table><tr><th>בקובץ</th><th>פריט</th><th>מחיר</th><th>עלות</th></tr>${imp.ok.map(x => `<tr><td>${esc(x.nm)}</td><td>${esc(x.m.name)}</td><td>${x.price ? `${x.m.price} ← <b>${x.price}</b>` : '-'}</td><td>${x.cost ? `<b>${x.cost}</b>` : x.lock ? 'מהקניות' : '-'}</td></tr>`).join('')}</table>
      <button class="big full" id="impok" style="margin-top:10px">עדכון ${imp.ok.length} פריטים</button>` : '<p class="note">לא נמצאה אף שורה שמתאימה לפריט בתפריט.</p>') + (imp.miss.length ? `<p class="note">לא הותאמו: ${imp.miss.map(esc).join(', ')}</p>` : '') : '';
    return `<div class="card"><div class="hd"><b>ייבוא מחירים מקובץ</b></div><p class="note">קובץ CSV (למשל הורדה מגוגל שיטס) או הדבקה: עמודת שם ועמודת מחיר מכירה, ועלות למנה אם יש. עלות של פריט שנקנה נשארת לפי הקניות.</p>
      <input type="file" id="impf" accept=".csv,.tsv,.txt,text/csv,text/plain"><textarea id="impt" rows="3" placeholder="או להדביק כאן שורות מהגיליון" style="margin-top:8px"></textarea>
      <button class="big full" id="impgo" style="margin-top:8px">קריאה והתאמה</button>${t}</div>`;
  }
  // ייבוא קניות מקובץ: שם, בקבוק/פחית, גודל, כמות, מחיר. כל פריט שמופיע בקובץ מקבל את השורות מהקובץ במקום הקנייה הקודמת
  let bimp = null;
  function parseBuy(txt) {
    const T = cellsOf(txt); if (!T) return { ok: [], miss: [] }; const { cells, h, hasH } = T;
    const col = (re, no = []) => hasH ? h.findIndex((c, i) => re.test(c) && !no.includes(i)) : -1;
    let ni = col(/שם|משקה|מוצר|פריט/); if (ni < 0) ni = 0;
    const si = col(/גודל|נפח|מ״ל|מ"ל|ליטר/, [ni]), qi = col(/כמות|מספר/, [ni, si]), ui = col(/יחידה|סוג|אריזה/, [ni, si, qi]), pi = col(/מחיר|סה|עלות|₪/, [ni, si, qi, ui]);
    const per = pi >= 0 && /ליחידה|לבקבוק|לפחית|אריזה|ליח/.test(h[pi]);
    const rows = buyRows().flatMap(x => x[1]), by = {}, miss = [];
    for (const r0 of cells.slice(hasH ? 1 : 0)) { const nm = r0[ni], k = nrm(nm); if (!k) continue;
      let ms = rows.filter(r => nrm(r.name) === k); if (ms.length !== 1) ms = rows.filter(r => nrm(r.name).includes(k) || k.includes(nrm(r.name)));
      const nums = r0.map((c, i) => i === ni ? null : numv(c));
      const q = qi >= 0 ? numv(r0[qi]) : null, p = pi >= 0 ? numv(r0[pi]) : hasH ? null : nums.filter(x => x != null).pop();
      if (ms.length !== 1 || !p) { miss.push(nm); continue; } const r = ms[0];
      const ut = (ui >= 0 ? r0[ui] : '') + ' ' + nm, u = r.mode !== 'bc' ? null : /פחית/.test(ut) ? 'can' : /בקבוק/.test(ut) ? 'l' : r.can ? 'can' : 'l';
      const st = si >= 0 ? r0[si] : '', sv = numv(st); let size = SZ(r, u)[0];
      if (r.mode === 'u') size = 1; else if (sv) { const ml = /מ/.test(st) ? sv : /ל/.test(st) || sv < 20 ? sv * 1000 : sv;
        size = r.mode === 'w' ? (ml >= 1000 ? 10 : ml < 20 ? sv : 5) : r.mode === 'sg' ? sv : ml; }
      const n = q || 1; (by[r.k] = by[r.k] || { r, nm, lines: [] }).lines.push({ n, size, price: r2(per ? p * n : p), ...(u ? { u } : {}) }); }
    return { ok: Object.values(by), miss };
  }
  function buyImpCard() {
    const t = bimp ? (bimp.ok.length ? `<table><tr><th>בקובץ</th><th>פריט</th><th>קנייה</th></tr>${bimp.ok.map(x => `<tr><td>${esc(x.nm)}</td><td>${esc(x.r.name)}${bought(x.r.k) ? ' <span class="note">(מחליף)</span>' : ''}</td><td>${x.lines.map(l => `${l.n} ${x.r.mode === 'u' ? 'יחידות' : l.u === 'can' ? 'פחיות' : x.r.mode === 'sg' ? 'סירים' : 'בקבוקים'} ${x.r.mode === 'u' ? '' : szTxt(x.r, l.size)} · ${l.price} ₪`).join('<br>')}</td></tr>`).join('')}</table>
      <button class="big full" id="bimpok" style="margin-top:10px">עדכון ${bimp.ok.length} פריטים בקניות</button>` : '<p class="note">לא נמצאה אף שורה שמתאימה לפריט בקניות.</p>') + (bimp.miss.length ? `<p class="note">לא הותאמו: ${bimp.miss.map(esc).join(', ')}</p>` : '') : '';
    return `<div class="card"><div class="hd"><b>ייבוא קניות מקובץ</b></div><p class="note">קובץ CSV או הדבקה מהגיליון: שם, בקבוק/פחית, גודל, כמות ומחיר (כולל לשורה, או "מחיר אריזה" ליחידה). פריט שמופיע בקובץ מקבל את הקנייה מהקובץ במקום מה שהיה.</p>
      <input type="file" id="bimpf" accept=".csv,.tsv,.txt,text/csv,text/plain"><textarea id="bimpt" rows="3" placeholder="למשל: וודקה | בקבוק | 700 | 3 | 180" style="margin-top:8px"></textarea>
      <button class="big full" id="bimpgo" style="margin-top:8px">קריאה והתאמה</button>${t}</div>`;
  }
  function menuView() {
    const cl = [...new Set(menu.map(m => m.cat))];
    const cupCard = `<div class="sec">כוסות וקערות חד״פ</div>` + cups.map(c => `<div class="card" data-cup="${esc(c.id)}"><div class="hd"><b>${esc(CUP[c.id] || c.name)}</b><span class="note">${menu.filter(m => m.cup === c.id).length} ${isBowl(c.id) ? 'פריטים' : 'משקאות'}</span></div>
      <div class="g">${bought('c:' + c.id) ? `<label>עלות ליחידה ₪${auto}<input disabled value="${priv.cupCosts[c.id] || 0}" title="מחושב מהקניות"></label><label>מלאי (${isBowl(c.id) ? 'קערות' : 'כוסות'})${auto}<input disabled value="${c.stock}" title="מחושב מהקניות"></label>` : `<label>עלות ליחידה ₪${fill(priv.cupCosts[c.id])}<input data-cupc="1" type="number" inputmode="decimal" step="0.1" value="${priv.cupCosts[c.id] || 0}"></label><label>מלאי (${isBowl(c.id) ? 'קערות' : 'כוסות'})${fill(c.stock)}${stepper('cs', c.stock)}</label>`}</div></div>`).join('') +
      `<p class="note">כל משקה או פריט אוכל שנמכר מוסיף לעלות את הכוס או הקערה שלו ומוריד אחת מהמלאי כשמסמנים שולם. מלאי כוסות וקערות לא חוסם הזמנות.</p>`;
    return impCard() + cupCard + cl.map(c => `<div class="sec">${esc(c)}</div>` + menu.filter(m => m.cat === c).map(m => `
      <div class="card${m.hide ? ' off' : ''}" data-id="${esc(m.id)}"><div class="hd"><b>${esc(m.name)}</b>${m.stock <= 0 ? '<span class="note" style="color:var(--bad)">אזל</span>' : ''}<span class="note">${m.hide ? 'מוסתר' : 'מוצג'}</span>
        <button class="sw${m.hide ? '' : ' on'}" data-hide="1" role="switch" aria-checked="${!m.hide}" aria-label="הצגה ללקוח"></button><button class="x del" data-del="1" aria-label="מחיקה">×</button></div>
      <div class="g"><label>שם<input data-f="name" value="${esc(m.name)}"></label><label>קטגוריה<select data-f="cat">${catList().map(c => `<option${c === m.cat ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
        <label>מחיר ₪${m.zsrc ? fill(m.price) : ''}<input data-f="price" type="number" inputmode="decimal" value="${m.price}"></label>${m.zsrc ? `<label>עלות למנה ₪${fill(priv.mixCosts[m.zsrc])}<input disabled value="${priv.mixCosts[m.zsrc] || 0}" title="נלקח מעלות המיקסר"></label>
        <label class="w">מלאי: משותף עם המיקסר ${esc(mixName(m.zsrc))} (${(mixers.find(z => z.id === m.zsrc) || {}).stock || 0} מנות). עלות ומלאי נערכים בלשונית מיקסרים.</label>` : `${lockP(m) ? `<label>עלות למנה ₪${auto}<input disabled value="${priv.costs[m.id] || 0}" title="מחושב מהקניות"></label>` : `<label>עלות למנה ₪${fill(priv.costs[m.id])}<input data-cost="1" type="number" inputmode="decimal" value="${priv.costs[m.id] || 0}"></label>`}
        ${m.src ? `<label class="w">מלאי: מבקבוקי ${esc(srcName(m.src))}, משותפים למיקס ולצ׳ייסר. ${m.ml} מ״ל למנה, נשארו ${m.stock} מנות. מתעדכן מלשונית קניות.</label>` : lockP(m) ? `<label>מלאי (מנות)${auto}<input disabled value="${m.stock}" title="מחושב מהקניות"></label>` : `<label>מלאי (מנות)${fill(m.stock)}${stepper('st', m.stock)}</label>`}`}
        <label>${isBowl(m.cup) || (m.cat === 'אוכל' || m.cat === 'מנצ׳יז') ? 'קערה חד״פ' : 'כוס חד״פ'}<select data-f="cup">${[['', 'בלי כוס או קערה'], ...Object.entries(CUP)].map(([k, n]) => `<option value="${k}"${(m.cup || '') === k ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
        ${m.zsrc ? '' : `<label class="w" style="display:flex;align-items:center;gap:8px;font-size:14px;color:var(--txt)"><input type="checkbox" data-f="mix" ${m.mix ? 'checked' : ''} style="width:22px;height:22px;min-height:0"> מיקס: הלקוח בוחר מיקסר</label>`}</div></div>`).join('')).join('') +
      `<button class="big full" id="newi">+ משקה חדש</button><p class="note">שינוי נשמר מיד ומופיע אצל הלקוח. המלאי יורד לבד כשמסמנים "שולם". מלאי ועלות שמסומנים "מהקניות" משתנים רק בלשונית קניות.</p>`;
  }
  function mixView() {
    return mixers.map(z => `<div class="card${z.hide ? ' off' : ''}" data-z="${esc(z.id)}"><div class="hd"><b>${esc(z.name)}</b>${z.stock <= 0 ? '<span class="note" style="color:var(--bad)">אזל</span>' : ''}<span class="note">${z.hide ? 'מוסתר' : 'מוצג'}</span>
      <button class="sw${z.hide ? '' : ' on'}" data-zh="1" role="switch" aria-checked="${!z.hide}" aria-label="הצגה ללקוח"></button><button class="x del" data-zd="1" aria-label="מחיקה">×</button></div>
      <div class="g"><label>שם<input data-zf="name" value="${esc(z.name)}"></label>${bought('z:' + z.id) ? `<label>מלאי (מנות)${auto}<input disabled value="${z.stock}" title="מחושב מהקניות"></label><label>עלות למנה ₪${auto}<input disabled value="${priv.mixCosts[z.id] || 0}" title="מחושב מהקניות"></label>` : `<label>מלאי (מנות)${stepper('zs', z.stock)}</label><label>עלות ליחידה ₪ (לשתייה קלה)${fill(priv.mixCosts[z.id])}<input data-zc="1" type="number" inputmode="decimal" step="0.1" value="${priv.mixCosts[z.id] || 0}"></label>`}</div></div>`).join('') +
      `<button class="big full" id="newz">+ מיקסר חדש</button><p class="note">מיקסר חדש מופיע מיד בבחירה של כל המיקסים. כל כוס מיקס מורידה מנה אחת מהמיקסר. שתייה קלה משתמשת באותו מלאי ובעלות שכאן.</p>`;
  }
  // ---------- קניות: מה שנקנה ובכמה → מלאי ועלות למנה, מחושבים לבד ----------
  function sold() { // מה כבר ירד מהמלאי (הזמנות ששולמו)
    const P = {}, Z = {}, Cu = {}, S = {};
    paidOrders().forEach(o => o.items.forEach(i => {
      const m = menu.find(x => x.id === i.pid) || {}, q = i.qty, c = cupOf(i.pid, i), src = i.src || m.src, ml = i.ml || m.ml;
      P[i.pid] = (P[i.pid] || 0) + q; if (i.zid) Z[i.zid] = (Z[i.zid] || 0) + q; if (c) Cu[c] = (Cu[c] || 0) + q; if (src && ml) S[src] = (S[src] || 0) + q * ml;
    }));
    return { P, Z, Cu, S };
  }
  const CAN = ['z0', 'z1', 'z2']; // קולה, זירו, סודה: פחית = מנה
  function buyRows() {
    return [
      ['אלכוהול: בקבוק משותף למיקס (60 מ״ל) ולצ׳ייסר (30 מ״ל)', spirits.filter(s => menu.some(m => m.src === s.id)).map(s => ({ k: 's:' + s.id, kind: 's', id: s.id, name: s.name, mode: 'sp' }))],
      ['בירה, יין, סנגריה, מנצ׳יז ועוד', menu.filter(m => !m.src && !m.zsrc && !m.mix).map(m => { if (m.id === 'sg') return { k: 'p:sg', kind: 'p', id: 'sg', name: m.name + ' (סיר כפול)', mode: 'sg' };
      const md = m.cat === 'סנגריה' || m.cat === 'יין' ? 'w' : /בירה|בירות|שתייה/.test(m.cat || '') ? 'bc' : 'u'; return { k: 'p:' + m.id, kind: 'p', id: m.id, name: m.name, mode: md }; })],
      ['מיקסרים ושתייה קלה (פחית = מנה, בקבוק = מנה לכל 150 מ״ל)', mixers.map(z => ({ k: 'z:' + z.id, kind: 'z', id: z.id, name: z.name, mode: 'bc', can: CAN.includes(z.id) }))],
      ['כוסות וקערות', cups.map(c => ({ k: 'c:' + c.id, kind: 'c', id: c.id, name: CUP[c.id] || c.name, mode: 'u' }))]
    ];
  }
  function buyNow(r) { // המצב היום, להצגה
    if (r.kind === 's') { const s = spirits.find(x => x.id === r.id) || { ml: 0 }, ps = menu.filter(m => m.src === r.id);
      return `נשארו ${s.ml} מ״ל: ${ps.map(m => `${Math.floor(s.ml / m.ml)} ${m.mix ? 'מיקסים' : 'צ׳ייסרים'} (${r2(priv.costs[m.id] || 0)} ₪ למנה)`).join(' או ')}`; }
    if (r.kind === 'p') { const m = menu.find(x => x.id === r.id) || {}; return `מלאי ${m.stock} מנות · עלות ${r2(priv.costs[r.id] || 0)} ₪ למנה` + (r.id === 'sg' ? `. סיר = 4 בקבוקי מלבק. כל סיר לוקח מהמלאי ${POT.jim} מ״ל ג׳ים בים, ${POT.z4} מ״ל תפוזים ו-${POT.z5} מ״ל חמוציות. במחיר: היין, התפוזים הטריים והתבלינים` : ''); }
    if (r.kind === 'z') { const z = mixers.find(x => x.id === r.id) || {}; return `מלאי ${z.stock} מנות · עלות ${r2(priv.mixCosts[r.id] || 0)} ₪ למנה`; }
    const c = cups.find(x => x.id === r.id) || {}; return `מלאי ${c.stock} · עלות ${r2(priv.cupCosts[r.id] || 0)} ₪ ליחידה`;
  }
  // כפתור בדיקה: פותח שיחה עם Claude עם בקשה לבדוק את הקניות מול מחשבון הבר
  const CALC_URL = 'https://claude.ai/artifact/1Rzxce8EaBMHVMfMnSTnn9';
  function chkUrl() {
    const out = [];
    buyRows().forEach(([t, rs]) => rs.filter(r => bought(r.k)).forEach(r => {
      const ls = BL(priv.buy[r.k]).map(l => { const u = uOf(r, l); return `${l.n}${u ? ' ' + (u === 'can' ? 'פחיות' : 'בקבוקים') : ''}${r.mode === 'u' ? '' : ' ' + szTxt(r, szOf(r, l, u))} ${l.price}₪`; });
      const st = r.kind === 's' ? (spirits.find(x => x.id === r.id) || { ml: 0 }).ml + 'מ״ל' : (r.kind === 'p' ? (menu.find(x => x.id === r.id) || {}) : r.kind === 'z' ? (mixers.find(x => x.id === r.id) || {}) : (cups.find(x => x.id === r.id) || {})).stock;
      out.push(`${r.name}: ${ls.join(' + ')} → מלאי ${st}`); }));
    const L = leftover();
    const q = `תבדוק לי את הקניות של מנדו בר מול מחשבון הבר: ${CALC_URL}\nהאם הכמויות, המלאי והעלות למנה מתאימים למחשבון? מה חסר או עודף לאירוע?\n\nסה״כ קניות ${Math.round(L.spent)} ₪, נשאר בבר ${Math.round(L.left)} ₪.\n${out.join('\n')}`;
    return 'https://claude.ai/new?q=' + encodeURIComponent(q);
  }
  const pend = {}; // שורות שנוספו ועוד לא מולאו
  // כל שורת קנייה היא בקבוק או פחית (או יחידות לכוסות ומנצ׳יז). גודל במ״ל
  const ML = s => s > 0 && s < 20 ? s * 1000 : s; // גודל ישן בליטרים
  const uOf = (r, l) => r.mode !== 'bc' ? null : l.u || (l.nm && /פחית/.test(l.nm) ? 'can' : l.nm && /בקבוק/.test(l.nm) ? 'l' : r.can ? 'can' : 'l');
  const SZ = (r, u) => r.mode === 'sp' ? [700, 750, 1000, 500] : r.mode === 'w' ? [5, 10] : r.mode === 'sg' ? [15, 30] : u === 'can' ? [330, 250, 500] : r.kind === 'z' ? [1500, 1000, 2000, 500] : [330, 500];
  const szTxt = (r, v) => r.mode === 'w' ? (v === 5 ? '750 מ״ל · 5 כוסות' : v === 10 ? '1.5 ל׳ · 10 כוסות' : v + ' כוסות') : r.mode === 'sg' ? v + ' כוסות' : v >= 1000 ? (v / 1000) + ' ל׳' : v + ' מ״ל';
  const szOf = (r, l, u) => { const L = SZ(r, u); if (r.mode === 'u') return 1; const v = r.mode === 'sp' || (r.mode === 'bc' && r.kind === 'z' && u === 'l') ? ML(l.size) : l.size;
    if (r.mode === 'bc' && (!(v >= 100) || (u === 'can' && v > 1000))) return L[0]; return v > 0 ? v : L[0]; };
  const port = (r, l) => { const u = uOf(r, l); return r.mode === 'u' ? l.n : r.mode === 'bc' ? (u === 'can' || r.kind !== 'z' ? l.n : l.n * ML(l.size) / 150) : r.mode === 'sp' ? l.n * ML(l.size) : l.n * l.size; };
  const newLine = (r, u) => { u = r.mode === 'bc' ? (u || (r.can ? 'can' : 'l')) : null; return { n: 0, size: r.mode === 'u' ? 1 : SZ(r, u)[0], price: 0, ...(u ? { u } : {}) }; };
  const TY = { can: 'פחית', l: 'בקבוק' };
  function lineHtml(r, l, i, cnt) {
    const u = uOf(r, l), sz = szOf(r, l, u), L = SZ(r, u), opts = L.includes(sz) ? L : L.concat(sz);
    const p = l.n > 0 ? port(r, { ...l, size: sz, u }) : 0, unit = r.mode === 'sp' ? 'מ״ל' : r.kind === 'c' ? 'יחידות' : 'מנות';
    const type = u ? `<div class="seg" role="group" aria-label="בקבוק או פחית"><button data-bseg="l" class="${u === 'l' ? 'on' : ''}">בקבוק</button><button data-bseg="can" class="${u === 'can' ? 'on' : ''}">פחית</button></div>`
      : `<span class="lt">${r.mode === 'u' ? 'יחידות' : r.mode === 'sg' ? 'סיר' : 'בקבוק'}</span>`;
    const size = r.mode === 'u' ? '' : `<div class="chips" role="group" aria-label="גודל"><input type="hidden" data-bs="1" data-bsu="${u || ''}" value="${sz}">${opts.map(v => `<button class="chip${v === sz ? ' on' : ''}" data-bsz="${v}">${szTxt(r, v)}</button>`).join('')}<button class="chip" data-bsz="o">אחר</button></div>`;
    return `<div class="bl" data-li="${i}"${u ? ` data-u="${u}"` : ''}>
      <div class="blr">${type}${cnt > 1 ? `<button class="bx" data-bldel="${i}" aria-label="הסרת השורה">×</button>` : ''}</div>${size}
      <div class="blr"><div class="stp"><button data-bq="1" aria-label="עוד אחד">+</button><input data-bn="1" type="number" inputmode="numeric" min="0" value="${l.n || ''}" placeholder="0" aria-label="כמות"><button data-bq="-1" aria-label="אחד פחות">−</button></div>
        <div class="fx"><input data-bp="1" type="number" inputmode="decimal" min="0" value="${l.price || ''}" placeholder="0" aria-label="מחיר כולל"><span>₪ סה״כ</span></div></div>
      ${p ? `<div class="blf">= ${Math.round(p)} ${unit}${l.price && r.mode !== 'sp' ? ` · ${r2(l.price / p)} ₪ ${r.kind === 'c' ? 'ליחידה' : 'למנה'}` : ''}</div>` : ''}</div>`;
  }
  function readLines(bt, r) {
    return [...bt.querySelectorAll('[data-li]')].map(g => { const v = a => { const i = g.querySelector(`[${a}]`); return i ? Math.max(0, parseFloat(i.value) || 0) : null; };
      const u = g.dataset.u || null, si = g.querySelector('[data-bs]');
      const size = r.mode === 'u' ? 1 : (u && si && si.dataset.bsu !== u) ? SZ(r, u)[0] : (v('data-bs') || SZ(r, u)[0]);
      return { n: v('data-bn'), size, price: v('data-bp') || 0, ...(u ? { u } : {}) }; });
  }
  function commitLines(r, ls) {
    const good = ls.filter(l => l.n > 0 && l.size > 0); pend[r.k] = ls.filter(l => !(l.n > 0));
    if (good.length) applyBuy(r, { lines: good }); else if (bought(r.k)) clearBuy(r); else render();
  }
  const spent0 = ls => ls.reduce((a, l) => a + (l.price || 0), 0);
  // יומן המלאי: המקום היחיד שמחשב כמה נשאר. נקנה − נמכר − סנגריה − הקרקס ± ספירה. כל המסכים והדוח קוראים מכאן
  const giftMl = r => r.kind === 's' ? priv.gifts.filter(g => g.src === r.id).reduce((a, g) => a + g.ml, 0) : 0;
  const soldOf = (s, r) => ({ s: s.S, p: s.P, z: s.Z, c: s.Cu })[r.kind][r.id] || 0;
  const remain = (r, b, s) => BL(b).reduce((a, l) => a + port(r, l), 0) - soldOf(s, r) - used(r.kind, r.id) - giftMl(r) + (priv.adj[r.k] || 0);
  const dbStock = r => r.kind === 's' ? (spirits.find(x => x.id === r.id) || { ml: 0 }).ml : (({ p: menu, z: mixers, c: cups })[r.kind].find(x => x.id === r.id) || { stock: 0 }).stock;
  const setStock = (r, v) => { v = Math.max(0, r.kind === 's' ? Math.round(v) : Math.floor(v + 1e-6));
    if (r.kind === 's') return DB.bar.saveSpirit(pin, { id: r.id, ml: v });
    if (r.kind === 'p') return DB.bar.saveProduct(pin, { ...menu.find(x => x.id === r.id), stock: v });
    if (r.kind === 'z') return DB.bar.saveMixer(pin, { ...mixers.find(x => x.id === r.id), stock: v });
    return DB.bar.saveCup(pin, { id: r.id, stock: v }); };
  function ledger() {
    const s = sold();
    return buyRows().flatMap(x => x[1]).filter(r => bought(r.k)).map(r => {
      const b = priv.buy[r.k], ls = BL(b), tot = ls.reduce((a, l) => a + port(r, l), 0), raw = remain(r, b, s), left = Math.max(0, raw), unit = tot ? spent0(ls) / tot : 0, sz = ls.map(l => ML(l.size)), now = dbStock(r);
      return { r, tot, spent: spent0(ls), sold: soldOf(s, r), pot: used(r.kind, r.id), gift: giftMl(r), adj: priv.adj[r.k] || 0, raw, left, unit, now,
        bottle: r.kind === 's' && sz.every(x => x === sz[0]) ? sz[0] : 0, off: Math.abs(now - (r.kind === 's' ? Math.round(left) : Math.floor(left + 1e-6))) >= 1, val: r.k === 'p:sg' ? 0 : left * unit };
    });
  }
  const r1 = n => (Math.round(n * 10) / 10).toLocaleString('he-IL');
  const qty = (x, v) => x.r.kind === 's' ? (x.bottle ? r1(v / x.bottle) + ' בק׳' : r1(v / 1000) + ' ל׳') : String(Math.floor(v + 1e-6));
  // הכסף: עלות = מה שיצא מהבר ולא חוזר. כך קניות = נצרך + הקרקס + נשאר, תמיד. מעוגל לשקל כדי שהשורות יסתכמו
  // החלוקה: הכנסות (כולל הקרקס) − עובדים − מע״מ − עלויות = נטו, והנטו מתחלק באחוזים
  function split(income, cost) {
    const C = priv.calc, R = Math.round, staff = R(C.staff), vat = R(income * C.vat / (100 + C.vat)); income = R(income); cost = R(cost);
    const net = income - staff - vat - cost, share = R(Math.max(0, net) * C.share / 100);
    return { income, staff, vat, vatP: C.vat, cost, net, share, shareP: C.share, bar: net - share };
  }
  function money() {
    const C = priv.calc, st = stats(), L = ledger(), R = Math.round, sum = (a, f) => a.reduce((t, x) => t + f(x), 0);
    const rev = R(st.cash + st.bit), cash = R(st.cash), spent = R(sum(L, x => x.spent)), gift = R(sum(priv.gifts, g => g.cost)), left = R(sum(L, x => x.val));
    const other = R(sum(st.pd, o => sum(o.items, i => i.qty * ((i.zid ? (bought('z:' + i.zid) ? 0 : priv.mixCosts[i.zid] || 0) : 0) // פריטים בלי קנייה רשומה: לפי העלות שהוזנה ידנית
      + (() => { const m = menu.find(x => x.id === i.pid) || {}, src = i.src || m.src; return m.zsrc || bought(src ? 's:' + src : 'p:' + i.pid) ? 0 : priv.costs[i.pid] || 0; })()
      + (() => { const c = cupOf(i.pid, i); return c && !bought('c:' + c) ? cupCost(c) : 0; })()))));
    const stockUsed = Math.max(0, spent - gift - left), usedUp = stockUsed + other,
      close = priv.close, D = split(rev + sum(priv.gifts, g => g.cost), close.length ? sum(close, x => x.c) : usedUp + gift); // close: רשימה סגורה של מה שלא חזר, במקום החישוב מהמלאי
    const sg = L.find(x => x.r.k === 'p:sg'), potV = sum(L.filter(x => x.pot), x => Math.max(0, x.pot - Math.max(0, x.adj)) * x.unit);
    const waste = !close.length && sg && sg.tot ? { n: Math.floor(sg.left), v: R(sg.left / sg.tot * (sg.spent + potV)) } : { n: 0, v: 0 };
    return { st, L, close, rev, cash, bit: rev - cash, spent, gift, left, stockUsed, used: usedUp, ...D, waste, off: L.filter(x => x.off), short: L.filter(x => x.raw < -0.5) };
  }
  const leftover = () => { const m = money(); return { spent: m.spent, left: m.left }; };
  function buyView() {
    const L = leftover();
    return `<div class="card btop"><div><div class="note">סה״כ קניות</div><b>${ils(L.spent)}</b><div class="note">נשאר בבר עכשיו: ${ils(L.left)}</div></div><a class="big" href="${esc(chkUrl())}" target="_blank" rel="noopener">לבדיקה מול מחשבון הבר ←</a></div>
${buyImpCard()}
      <p class="note">ממלאים מה קנית ובכמה (מחיר כולל לכל השורה). המלאי והעלות למנה מחושבים לבד, פחות מה שכבר נמכר, ונכנסים למחשבון ולסיכום. הצ׳ייסר החינמי בכניסה לא כאן.</p>` +
      buyRows().map(([title, rows]) => `<div class="sec">${esc(title)}</div>` + rows.map(r => { const b = priv.buy[r.k], on = tN(b) > 0, ls = BL(b).concat(pend[r.k] || []); if (!ls.length) ls.push(newLine(r));
        return `<div class="card bc${on ? ' on' : ''}" data-buy="${esc(r.k)}"><div class="hd"><b>${esc(r.name)}</b><span class="pill">${on ? 'נקנה' : 'לא נקנה'}</span>${on ? '<button class="bx" data-bdel="1" aria-label="הסרה מהקניות" title="הסרה מהקניות">×</button>' : ''}</div>
          ${ls.map((l, i) => lineHtml(r, l, i, ls.length)).join('')}
          ${r.mode === 'bc' ? '<div class="adds"><button class="lnk" data-badd="l">+ בקבוק</button><button class="lnk" data-badd="can">+ פחית</button></div>' : r.mode === 'u' ? '' : '<button class="lnk" data-badd="1">+ עוד גודל</button>'}<div class="bsum">${esc(buyNow(r))}</div>${r.kind !== 'c' ? '<button class="lnk del" data-bkill="1">' + (r.kind === 'z' ? 'מחיקת המיקסר' : 'מחיקת הפריט מהתפריט') + '</button>' : ''}</div>`; }).join('')).join('') +
      `<div class="sec">הוספת פריט חדש</div><div class="card" id="addf"><div class="g"><label>שם<input id="an" placeholder="למשל: יין רוזה"></label>
        <label>קטגוריה<select id="ac">${catList().map(c => `<option>${esc(c)}</option>`).join('')}</select></label>
        <label>מחיר ללקוח ₪<input id="ap" type="number" inputmode="decimal" min="0" value="20"></label>
        <label>כוס או קערה<select id="au">${[['cold', 'כוס קר'], ['shot', 'כוס צ׳ייסר'], ['hot', 'כוס חם'], ['bowl_s', 'קערה קטנה'], ['bowl_l', 'קערה גדולה'], ['', 'בלי']].map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select></label></div>
        <button class="big full" id="addbuy" style="margin-top:10px">+ הוספה לתפריט ולקניות</button><p class="note">הפריט מופיע מיד בתפריט, ואזל עד שממלאים לו קנייה כאן.</p></div>`;
  }
  // סנגריה חמה: מתכון כפול לסיר. לוקחת ג׳ים בים ומיצים מאותו מלאי של הבר
  const POT = { jim: 180, z4: 900, z5: 450 };
  const pots = () => tN(priv.buy['p:sg']);
  const used = (kind, id) => kind === 's' && POT[id] ? pots() * POT[id] : kind === 'z' && POT[id] ? pots() * POT[id] / 150 : 0;
  async function applyBuy(r, b, cascade = true) {
    if (cascade) { // נתונים טריים מהשרת לפני שמחשבים, ואזהרה לפני שמשהו מתאפס
      try { const [pv, o] = await Promise.all([DB.bar.getPrivate(pin), DB.listOrders()]); priv = normPriv(pv); orders = o; } catch (e) { toast('לא נשמר: ' + e.message, true); return refresh(); }
      const old = priv.buy[r.k], all0 = buyRows().flatMap(x => x[1]), s0 = sold(), w = []; priv.buy[r.k] = b;
      (r.k === 'p:sg' ? ['p:sg', 's:jim', 'z:z4', 'z:z5'] : [r.k]).forEach(k => { const x = all0.find(y => y.k === k); if (x && bought(k) && remain(x, priv.buy[k], s0) <= 0) w.push(x.name); });
      const big = r.k === 'p:sg' && tN(b) > 5 ? `רשמת ${tN(b)} סירים, שהם ${BL(b).reduce((a, l) => a + l.n * l.size, 0)} כוסות.\n` : '';
      if ((w.length || big) && !confirm(big + (w.length ? 'לפי הכמות הזאת, אלה יופיעו כאזלו: ' + w.join(', ') + '.\n' : '') + 'לשמור?')) { if (old) priv.buy[r.k] = old; else delete priv.buy[r.k]; return render(); }
    }
    const s = sold(), ops = []; let fn;
    if (r.k === 'p:sg') priv.buy['p:sg'] = b;
    const nb = b, put = () => setStock(r, remain(r, nb, s));
    const ls = BL(b), PR = ls.reduce((a, l) => a + l.price, 0), pt = l => port(r, l);
    const all = ls.reduce((a, l) => a + pt(l), 0); b = { n: tN(b), price: PR };
    if (r.kind === 's') { const tot = all; ops.push(put);
      fn = p => menu.filter(m => m.src === r.id).forEach(m => { p.costs[m.id] = r2(b.price / tot * m.ml); }); }
    else if (r.kind === 'p') { const m = menu.find(x => x.id === r.id), tot = Math.floor(all); ops.push(put);
      fn = p => { let extra = 0; if (m.id === 'sg') { const j = BL(p.buy['s:jim']), jml = j.reduce((a, l) => a + l.n * ML(l.size), 0); extra = b.n * ((jml ? j.reduce((a, l) => a + l.price, 0) / jml : 0) * POT.jim + (p.mixCosts.z4 || 0) * POT.z4 / 150 + (p.mixCosts.z5 || 0) * POT.z5 / 150); } p.costs[m.id] = r2((b.price + extra) / tot); }; }
    else if (r.kind === 'z') { const z = mixers.find(x => x.id === r.id), tot = Math.floor(all); ops.push(put); fn = p => { p.mixCosts[z.id] = r2(b.price / tot); }; }
    else { const tot = Math.floor(all); ops.push(put); fn = p => { p.cupCosts[r.id] = r2(b.price / tot); }; }
    const ok = await act(async () => { await savePriv(p => { p.buy[r.k] = { lines: ls }; fn(p); }); for (const op of ops) await op(); }, 'נשמר: המלאי והעלות עודכנו');
    if (!ok || !cascade) return; // מה שקשור לסנגריה מתעדכן גם הוא
    const rows = buyRows().flatMap(x => x[1]), again = k => { const x = rows.find(y => y.k === k), bb = priv.buy[k]; return x && tN(bb) > 0 ? applyBuy(x, bb, false) : null; };
    if (r.k === 'p:sg') { for (const k of ['s:jim', 'z:z4', 'z:z5']) await again(k); await again('p:sg'); }
    else if (['s:jim', 'z:z4', 'z:z5'].includes(r.k)) await again('p:sg');
  }
  // הסרה מהקניות: הקנייה נמחקת, המלאי מתאפס והשדות חוזרים לעריכה ידנית
  async function clearBuy(r) {
    const s = sold(), ops = [];
    if (r.kind === 's') ops.push(() => DB.bar.saveSpirit(pin, { id: r.id, ml: 0 }));
    else if (r.kind === 'p') { const m = menu.find(x => x.id === r.id); ops.push(() => DB.bar.saveProduct(pin, { ...m, stock: 0 })); }
    else if (r.kind === 'z') { const z = mixers.find(x => x.id === r.id); ops.push(() => DB.bar.saveMixer(pin, { ...z, stock: 0 })); }
    else ops.push(() => DB.bar.saveCup(pin, { id: r.id, stock: 0 }));
    await act(async () => { await savePriv(p => { delete p.buy[r.k]; delete p.adj[r.k]; }); for (const op of ops) await op(); }, 'הוסר מהקניות');
    const rows = buyRows().flatMap(x => x[1]), again = k => { const x = rows.find(y => y.k === k), bb = priv.buy[k]; return x && tN(bb) > 0 ? applyBuy(x, bb, false) : null; };
    if (r.k === 'p:sg') for (const k of ['s:jim', 'z:z4', 'z:z5']) await again(k);
    else if (['s:jim', 'z:z4', 'z:z5'].includes(r.k)) await again('p:sg');
  }
  function catView() {
    const L = catList();
    return L.map((c, i) => { const n = menu.filter(m => m.cat === c).length;
      return `<div class="card" data-k="${esc(c)}"><div class="hd"><b>${esc(c)}</b><span class="note">${n ? n + ' פריטים' : 'ריקה'}</span>
        <button class="x" data-kmv="-1" aria-label="למעלה"${i ? '' : ' disabled'}>↑</button><button class="x" data-kmv="1" aria-label="למטה"${i < L.length - 1 ? '' : ' disabled'}>↓</button>${n ? '' : '<button class="x del" data-kdel="1" aria-label="מחיקה">×</button>'}</div>
        <div class="g"><label class="w">שם (משנה לכל הפריטים שבה)<input data-kren="1" value="${esc(c)}"></label></div></div>`; }).join('') +
      `<button class="big full" id="newk">+ קטגוריה חדשה</button><p class="note">הסדר כאן הוא הסדר אצל הלקוח. מעבירים פריט לקטגוריה בבחירה ב"תפריט ומלאי".</p>`;
  }
  // סידור מחדש: ממספרים את כל הפריטים לפי סדר הקטגוריות
  const resort = L => act(async () => { let n = 1;
    for (const c of L) for (const m of menu.filter(x => x.cat === c).sort((a, b) => a.sort - b.sort)) { if (m.sort !== n) await DB.bar.saveProduct(pin, { ...m, sort: n }); n++; }
  }, 'הסדר נשמר');
  const ln = (a, x, c) => `<div class="${c || ''}"><span>${a}</span><b>${x}</b></div>`;
  function calcView() {
    const C = priv.calc, proj = C.mode !== 'real', M = money();
    const top = `<div class="seg2"><button class="chip${proj ? '' : ' on'}" data-cm="real">מה היה בפועל</button><button class="chip${proj ? ' on' : ''}" data-cm="proj">תחזית לערב הבא</button></div>`;
    const sets = `<div class="sec">הגדרות החישוב</div><div class="card"><div class="g"><label>עובדים ₪<input type="number" min="0" value="${C.staff}" data-cc="staff"></label><label>מע״מ %<input type="number" min="0" value="${C.vat}" data-cc="vat"></label><label class="w">אחוז לשחר מהנטו<input type="number" min="0" max="100" value="${C.share}" data-cc="share"></label></div></div>`;
    const tail = D => ln('פחות עובדים', ils(D.staff)) + ln(`פחות מע״מ (${D.vatP}%)`, ils(D.vat)) + ln('פחות עלויות', ils(D.cost)) + ln('נטו', ils(D.net), 'tot' + (D.net < 0 ? ' neg' : '')) + ln(`${D.shareP}% לשחר`, ils(D.share), 'big') + ln(`${100 - D.shareP}% לבר`, ils(D.bar), 'big');
    if (proj) {
      const v = menu.filter(m => !m.hide && !m.zsrc), n = Math.max(v.length, 1), mx = mixers.filter(z => !z.hide), avgZ = mx.reduce((s, z) => s + (priv.mixCosts[z.id] || 0), 0) / Math.max(mx.length, 1);
      const rev = C.proj * v.reduce((s, m) => s + m.price, 0) / n, cost = C.proj * v.reduce((s, m) => s + unitCost(m.id) + (m.mix ? avgZ : 0) + cupCost(m.cup), 0) / n;
      return top + `<div class="card"><label>כמה פריטים יימכרו: <b>${C.proj}</b><input type="range" min="0" max="600" step="10" value="${C.proj}" data-cc="proj"></label><div class="rc">${ln('הכנסות צפויות', ils(rev))}${tail(split(rev, cost))}</div><p class="note">הערכה לפי ממוצע של כל התפריט, לא לפי מה שבאמת נמכר.</p></div>` + sets;
    }
    return top + offWarn(M) + `<div class="card"><div class="rc">${ln('נכנס מ-' + M.st.pd.length + ' הזמנות', ils(M.rev))}${M.gift ? ln('הקרקס קנה מהבר', ils(M.gift)) + ln('סך ההכנסות', ils(M.income), 'sub') : ''}${tail(M)}</div>
      ${M.waste.n ? `<p class="note">העלויות הן רק מה שיצא מהבר${M.gift ? `, כולל ${ils(M.gift)} של הבקבוקים שהקרקס קנה` : ''}. יש בהן גם ${M.waste.n} כוסות סנגריה שבושלו ולא נמכרו, בערך ${ils(M.waste.v)}.</p>` : ''}</div>
      ${M.close.length ? `<div class="sec">מה לא חזר</div><div class="card"><div class="rc">${M.close.map(x => ln(esc(x.n), ils(x.c))).join('')}${ln('סך העלויות', ils(M.cost), 'tot')}</div><p class="note">העלויות לפי הרשימה הזאת. כל השאר חזר ולא נספר.</p><button class="lnk" data-x="unclose">לחזור לחישוב לפי המלאי</button></div>` : M.spent ? `<div class="sec">לאן הלכו הקניות</div><div class="card"><div class="rc">${ln('קניות', ils(M.spent))}${ln('נצרך', ils(M.stockUsed))}${M.gift ? ln('הקרקס קנה מהבר: ' + esc(priv.gifts.map(g => g.name).join(', ')), ils(M.gift)) : ''}${ln('נשאר בבר', ils(M.left), 'tot')}</div></div>` : ''}` + '<button class="big full" data-x="rep">דוח לאחראים בבר</button>' + sets;
  }
  const offWarn = M => M.off.length ? `<div class="warn" style="margin-bottom:10px">המלאי באפליקציה לא תואם לחישוב: ${M.off.map(x => `${esc(x.r.name)} (רשום ${qty(x, x.now)}, אמור להיות ${qty(x, x.left)})`).join(', ')}. ספרת בפועל? תעדכן ב"סיכום".<button class="big full" data-x="fixstk">לתקן לפי החישוב</button></div>` : '';
  function stats() {
    const pd = paidOrders(), per = {};
    pd.forEach(o => o.items.forEach(i => { per[i.name] = per[i.name] || { q: 0, r: 0 }; per[i.name].q += i.qty; per[i.name].r += i.qty * i.price; }));
    const s = f => pd.filter(f).reduce((a, o) => a + o.total, 0);
    return { pd, per, cash: s(o => o.paid_method === 'cash'), bit: s(o => o.paid_method === 'bit'), pend: orders.filter(o => !o.paid_method && !o.cancelled_at) };
  }
  function sumView() {
    const M = money(), s = M.st, rows = Object.entries(s.per).sort((a, b) => b[1].r - a[1].r);
    return offWarn(M) + `<button class="big full" data-x="rep" style="margin:0 0 10px">דוח לאחראים בבר</button>
      <div class="card"><div class="rc">${ln('ביט', ils(M.bit))}${ln('מזומן', ils(M.cash))}${ln('סה״כ, ' + s.pd.length + ' הזמנות', ils(M.rev), 'tot')}</div>${s.pend.length ? `<p class="note">${s.pend.length} ממתינות לתשלום: ${ils(s.pend.reduce((a, o) => a + o.total, 0))}</p>` : ''}</div>
      ${M.L.length ? `<div class="sec">מלאי: נקנה פחות מה שיצא</div><div class="card"><table class="inv"><tr><th>פריט</th><th>נקנה</th><th>יצא</th><th>נשאר</th><th></th></tr>${M.L.map(x => `<tr><td>${esc(x.r.name)}<small>${[x.pot ? 'לסנגריה ' + qty(x, x.pot) : '', x.gift ? 'לקרקס ' + qty(x, x.gift) : '', x.adj ? 'תוקן לפי ספירה' : ''].filter(Boolean).join(' · ')}</small></td><td>${qty(x, x.tot)}</td><td>${qty(x, x.tot - x.left)}</td><td><b>${qty(x, x.left)}</b></td><td><button class="lnk" data-x="cnt" data-k="${esc(x.r.k)}">ספירה</button></td></tr>`).join('')}</table><p class="note">"ספירה": כותבים כמה נשאר באמת, והמלאי והרווח מתעדכנים לפי זה.</p></div>` : ''}
      <div class="sec">מה נמכר</div><div class="card"><table><tr><th>פריט</th><th>כמות</th><th>הכנסה</th></tr>${rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${v.q}</td><td>${ils(v.r)}</td></tr>`).join('') || '<tr><td colspan="3" class="note">עוד אין מכירות</td></tr>'}</table></div>
      <button class="big ghost full" id="csv">ייצוא CSV של כל ההזמנות</button>`;
  }
  // פעולות של סיכום, ספירה ודוח
  document.addEventListener('click', async e => {
    const t = e.target.closest('[data-x]'); if (!t) return; const a = t.dataset.x;
    if (a === 'unclose') return confirm('למחוק את הרשימה ולחשב עלויות לפי המלאי?') && act(() => savePriv(p => { p.close = []; }), 'נשמר');
    if (a === 'rep') return BarReport.open(money(), priv.gifts);
    if (a === 'fixstk') return act(async () => { for (const x of money().off) await setStock(x.r, x.left); }, 'המלאי תוקן');
    if (a === 'cnt') { const x = ledger().find(y => y.r.k === t.dataset.k); if (!x) return;
      const v = prompt(`${x.r.name}: כמה נשאר בפועל${x.r.kind === 's' ? ', במ״ל' : ''}?`, x.r.kind === 's' ? Math.round(x.left) : Math.floor(x.left + 1e-6)); if (v === null) return;
      const n = parseFloat(v); if (!(n >= 0)) return toast('צריך לכתוב מספר', true);
      act(async () => { await savePriv(p => { const d = r2(n - (x.raw - x.adj)); if (Math.abs(d) < 0.01) delete p.adj[x.r.k]; else p.adj[x.r.k] = d; }); await setStock(x.r, n); }, 'הספירה נשמרה'); }
  });
  function setView() {
    const url = location.origin + location.pathname.replace(/bar(\.html)?$/, '');
    return `<div class="card"><b style="color:var(--ink)">מספר ביט לתשלום</b><input id="bitn" value="${esc(settings.bit_phone || '')}" inputmode="tel" dir="ltr" placeholder="05X-XXXXXXX" style="margin-top:8px">
      <b style="color:var(--ink);display:block;margin-top:12px">קישור ביט (מתוך ה-QR של ביט)</b><input id="bitl" value="${esc(settings.bit_link || '')}" inputmode="url" dir="ltr" placeholder="https://www.bitpay.co.il/app/me/..." style="margin-top:8px">
      <p class="note">בלי מספר ובלי קישור, כפתור הביט לא מוצג ללקוח. עם קישור, כפתור הביט פותח את ביט ישר על התשלום לבר והסכום מועתק ללקוח (בקישור ביט אין דרך מתועדת למלא סכום מראש).</p></div>
      <div class="card"><b style="color:var(--ink)">החלפת PIN</b><div style="display:flex;gap:8px;margin-top:8px"><input id="np" type="password" inputmode="numeric" placeholder="PIN חדש (4–8 ספרות)"><button class="big" id="newpin" style="flex:none">החלפה</button></div></div>
      <div class="card"><b style="color:var(--ink)">קישור ללקוחות (ל-QR)</b><div style="display:flex;gap:8px;margin-top:8px"><input readonly dir="ltr" value="${esc(url)}"><button class="big ghost" data-copyurl="${esc(url)}" style="flex:none">העתקה</button></div></div>
      <div class="card" style="display:flex;align-items:center;gap:10px"><b style="flex:1;color:var(--ink)">צליל בהזמנה חדשה</b><button class="sw${sound ? ' on' : ''}" id="snd" role="switch" aria-checked="${sound}" aria-label="צליל"></button></div>
      <div class="card"><b style="color:var(--ink)">איפוס הזמנות</b><p class="note">מוחק את כל ההזמנות ומתחיל מספור מ-101. לניקוי בדיקות לפני האירוע. המלאי לא משתנה.</p><button class="big ghost full" id="reset" style="color:var(--bad)">מחיקת כל ההזמנות</button></div>
      <p class="note">מצב: ${DB.mode === 'local' ? 'מקומי (בדיקה, הנתונים רק בדפדפן הזה)' : 'Supabase (חי)'}</p><button class="big ghost full" id="logout">יציאה</button>`;
  }
  let fq = ''; // חיפוש בלשוניות עם הרבה פריטים
  function applyFq() {
    const v = $('#view'), q = fq.trim(); if (!v) return; let sec = null, any = false;
    const done = () => { if (sec) sec.style.display = any || !q ? '' : 'none'; };
    [...v.children].forEach(e => { if (e.classList.contains('sec')) { done(); sec = e; any = false; return; }
      if (!e.matches('.card[data-id],.card[data-z],.card[data-buy],.card[data-cup]')) return;
      const t = ((e.querySelector('.hd b') || {}).textContent || '') + ' ' + (sec ? sec.textContent : ''), ok = !q || t.includes(q);
      e.style.display = ok ? '' : 'none'; if (ok) any = true; });
    done();
  }
  function render() {
    const T = [['o', 'הזמנות'], ['m', 'תפריט ומלאי'], ['x', 'מיקסרים'], ['b', 'קניות'], ['k', 'קטגוריות'], ['p', 'מחשבון רווח'], ['r', 'סיכום'], ['g', 'ביט והגדרות']];
    const open = orders.filter(o => !o.cancelled_at && !o.served_at).length, inn = paidOrders().reduce((a, o) => a + o.total, 0);
    const low = menu.filter(m => !m.hide && !m.zsrc && !m.src && m.stock <= 5).length + spirits.filter(s => menu.some(m => m.src === s.id && !m.hide && m.stock <= 5)).length + mixers.filter(z => !z.hide && z.stock <= 5).length;
    const focusQ = document.activeElement && document.activeElement.id === 'q', focusF = document.activeElement && document.activeElement.id === 'fq';
    $('#view').innerHTML = `<div class="topbar"><button class="oc ${settings.is_open ? 'open' : 'shut'}" id="toggle">${settings.is_open ? '● פתוח להזמנות' : '● סגור להזמנות'}</button><a class="chip" href="./" target="_blank" rel="noopener" style="display:inline-flex;align-items:center;height:40px;text-decoration:none">צד לקוח</a></div>
      ${defaultPin ? '<div class="warn">ה-PIN עדיין ברירת המחדל. להחליף בלשונית "ביט והגדרות".</div>' : ''}
      ${!settings.bit_phone && !settings.bit_link ? '<div class="warn">עוד לא הוזן ביט: הלקוחות יכולים לשלם רק במזומן.</div>' : ''}
      <div class="stats"><div><b>${open}</b><span>הזמנות פתוחות</span></div><div><b>${ils(inn)}</b><span>נכנס עד עכשיו</span></div><div><b style="color:${low ? 'var(--bad)' : 'var(--ok)'}">${low}</b><span>כמעט נגמרים</span></div></div>
      <div class="tabs mtabs">${T.map(t => `<button class="chip${t[0] === tab ? ' on' : ''}" data-t="${t[0]}">${t[1]}</button>`).join('')}</div>
      ${'mxb'.includes(tab) ? `<input id="fq" type="search" class="fq" placeholder="חיפוש פריט..." value="${esc(fq)}" autocomplete="off">` : ''}
      ${tab === 'o' ? ordersView() : tab === 'm' ? menuView() : tab === 'x' ? mixView() : tab === 'b' ? buyView() : tab === 'k' ? catView() : tab === 'p' ? calcView() : tab === 'r' ? sumView() : setView()}`;
    if (focusQ) { const q = $('#q'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
    if ('mxb'.includes(tab)) { applyFq(); if (focusF) { const q = $('#fq'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); } }
  }

  function csv() {
    const L = { cash: 'מזומן', bit: 'ביט' }, s = stats();
    const rows = [['מספר', 'זמן הזמנה', 'משקאות', 'סכום', 'ביקש לשלם', 'שולם ב', 'זמן תשלום', 'הוגש', 'בוטל']];
    orders.slice().reverse().forEach(o => rows.push([o.number, new Date(o.created_at).toLocaleString('he-IL'), o.items.map(i => i.qty + '× ' + i.name).join('; '), o.total,
      L[o.requested_method] || '', L[o.paid_method] || '', time(o.paid_at), o.served_at ? 'כן' : '', o.cancelled_at ? 'כן' : '']));
    rows.push([], ['סה״כ', '', '', s.cash + s.bit], ['מזומן', '', '', s.cash], ['ביט', '', '', s.bit]);
    const text = '﻿' + rows.map(r => r.map(v => '"' + String(v).replace(/"/g, '""') + '"').join(',')).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
    a.download = 'mendo-bar-' + new Date().toISOString().slice(0, 10) + '.csv'; a.click();
  }

  const saveP = m => act(() => DB.bar.saveProduct(pin, m), 'נשמר');
  const saveZ = z => act(() => DB.bar.saveMixer(pin, z), 'נשמר');
  // שמירה בטוחה: מושכים קודם את הנתונים העדכניים, כדי לא לדרוס עלויות ששונו ממכשיר אחר
  let saving = 0;
  async function savePriv(fn) {
    saving++;
    try { const p = normPriv(await DB.bar.getPrivate(pin)); if (fn) fn(p); await DB.bar.savePrivate(pin, p); priv = p; }
    catch (e) { const x = new Error('לא נשמר: ' + e.message); x.code = e.code; x.shown = true; toast(x.message, true); throw x; }
    finally { saving--; }
  }
  window.addEventListener('unhandledrejection', e => { if (e.reason && e.reason.shown) { e.preventDefault(); refresh(); } });

  document.addEventListener('click', e => {
    if (e.target.id === 'bimpgo') { bimp = parseBuy($('#bimpt').value); render(); return; }
    if (e.target.id === 'bimpok' && bimp) { const L = bimp.ok; bimp = null; (async () => { for (const x of L) await applyBuy(x.r, { lines: x.lines }); })(); return; }
    if (e.target.id === 'impgo') { imp = parseImp($('#impt').value); render(); return; }
    if (e.target.id === 'impok' && imp) { const L = imp.ok; imp = null; act(async () => { for (const x of L) if (x.price) await DB.bar.saveProduct(pin, { ...x.m, price: x.price });
      if (L.some(x => x.cost)) await savePriv(p => { L.forEach(x => { if (x.cost) p.costs[x.m.id] = x.cost; }); }); }, 'עודכן'); return; }
    const t = e.target.closest('button'); if (!t) return; const d = t.dataset;
    if (d.k) {
      if (d.k === 'del') typed = typed.slice(0, -1); else if (d.k === 'ok') { if (typed) tryPin(typed); return; } else if (typed.length < 8) typed += d.k;
      pinView(); return;
    }
    const mt = t.closest('[data-id]'), m = mt && menu.find(x => x.id === mt.dataset.id);
    const zt = t.closest('[data-z]'), z = zt && mixers.find(x => x.id === zt.dataset.z);
    if (d.t) { tab = d.t; fq = ''; render(); scrollTo(0, 0); }
    else if (d.f) { filt = d.f; search = ''; render(); }
    else if (t.id === 'toggle') { if (settings.is_open && !confirm('לסגור את הבר להזמנות חדשות?')) return; act(() => DB.bar.updateSettings(pin, { is_open: !settings.is_open })); }
    else if (d.paid != null) act(() => DB.bar.setPaid(pin, d.id, d.paid || null));
    else if (d.srv) act(() => DB.bar.setServed(pin, d.id, d.srv === '1'));
    else if (d.cx) { if (confirm('לבטל את ההזמנה?')) act(() => DB.bar.cancel(pin, d.cx, true)); }
    else if (d.uncx) act(() => DB.bar.cancel(pin, d.uncx, false));
    else if (d.st && m) saveP({ ...m, stock: Math.max(0, m.stock + +d.st) });
    else if (d.hide && m) saveP({ ...m, hide: !m.hide });
    else if (d.del && m) { if (confirm('למחוק את ' + m.name + '?')) act(() => DB.bar.deleteProduct(pin, m.id), 'נמחק'); }
    else if (d.zs && z) saveZ({ ...z, stock: Math.max(0, z.stock + +d.zs) });
    else if (d.cs && t.closest('[data-cup]')) { const c = cups.find(x => x.id === t.closest('[data-cup]').dataset.cup); if (c) act(() => DB.bar.saveCup(pin, { id: c.id, stock: Math.max(0, c.stock + +d.cs) }), 'נשמר'); }
    else if (d.zh && z) saveZ({ ...z, hide: !z.hide });
    else if (d.zd && z) { if (confirm('למחוק את ' + z.name + '?')) act(() => DB.bar.deleteMixer(pin, z.id), 'נמחק'); }
    else if (t.id === 'newi') act(() => DB.bar.saveProduct(pin, { id: 'u' + Date.now().toString(36), name: 'משקה חדש', cat: 'אחר', price: 20, stock: 20, mix: false, hide: true, sort: menu.length + 1, cup: 'cold' }), 'נוסף (מוסתר עד שמפעילים)');
    else if (t.id === 'newz') act(() => DB.bar.saveMixer(pin, { id: 'z' + Date.now().toString(36), name: 'מיקסר חדש', stock: 30, hide: true, sort: mixers.length + 1 }), 'נוסף (מוסתר עד שמפעילים)');
    else if (d.bsz) { const g = t.closest('[data-li]'), bt = t.closest('[data-buy]'), r = buyRows().flatMap(x => x[1]).find(x => x.k === bt.dataset.buy), h = g.querySelector('[data-bs]'); if (!r) return;
      let x = +d.bsz; if (d.bsz === 'o') { x = parseFloat(prompt(r.mode === 'w' || r.mode === 'sg' ? 'כמה כוסות?' : 'גודל במ״ל (למשל 330, 1500)') || ''); if (!(x > 0)) return; }
      h.value = x; h.dataset.bsu = g.dataset.u || ''; commitLines(r, readLines(bt, r)); }
    else if (d.bq) { const g = t.closest('[data-li]'), bt = t.closest('[data-buy]'), r = buyRows().flatMap(x => x[1]).find(x => x.k === bt.dataset.buy), i = g.querySelector('[data-bn]'); if (!r) return; i.value = Math.max(0, (parseFloat(i.value) || 0) + +d.bq); commitLines(r, readLines(bt, r)); }
    else if (d.bseg) { const g = t.closest('[data-li]'), bt = t.closest('[data-buy]'), r = buyRows().flatMap(x => x[1]).find(x => x.k === bt.dataset.buy); if (!r || g.dataset.u === d.bseg) return; g.dataset.u = d.bseg; commitLines(r, readLines(bt, r)); }
    else if (d.badd || d.bldel != null) { const bt = t.closest('[data-buy]'), r = buyRows().flatMap(x => x[1]).find(x => x.k === bt.dataset.buy); if (!r) return; const ls = readLines(bt, r);
      if (d.badd) { pend[r.k] = ls.filter(l => !(l.n > 0)).concat(newLine(r, d.badd === 'can' || d.badd === 'l' ? d.badd : null)); render(); } else { ls.splice(+d.bldel, 1); commitLines(r, ls); } }
    else if (d.bkill && /^s:/.test(t.closest('[data-buy]').dataset.buy)) { const k = t.closest('[data-buy]').dataset.buy, id = k.slice(2), ps = menu.filter(x => x.src === id); if (confirm('למחוק את ' + srcName(id) + ' (' + ps.map(x => x.name).join(', ') + ') מהתפריט ומהקניות?')) act(async () => { await savePriv(p => { delete p.buy[k]; ps.forEach(x => delete p.costs[x.id]); }); for (const x of ps) await DB.bar.deleteProduct(pin, x.id); }, 'נמחק'); }
    else if (d.bkill && /^z:/.test(t.closest('[data-buy]').dataset.buy)) { const k = t.closest('[data-buy]').dataset.buy, z = mixers.find(x => 'z:' + x.id === k), ps = z ? menu.filter(x => x.zsrc === z.id) : []; if (z && confirm('למחוק את ' + z.name + (ps.length ? ' (' + ps.map(x => x.name).join(', ') + ')' : '') + ' מהתפריט ומהקניות?')) act(async () => { await savePriv(p => { delete p.buy[k]; delete p.mixCosts[z.id]; ps.forEach(x => delete p.costs[x.id]); }); for (const x of ps) await DB.bar.deleteProduct(pin, x.id); await DB.bar.deleteMixer(pin, z.id); }, 'נמחק'); }
    else if (d.bkill) { const k = t.closest('[data-buy]').dataset.buy, m = menu.find(x => 'p:' + x.id === k); if (m && confirm('למחוק את ' + m.name + ' מהתפריט ומהקניות?')) act(async () => { await savePriv(p => { delete p.buy[k]; delete p.costs[m.id]; }); await DB.bar.deleteProduct(pin, m.id); }, 'נמחק'); }
    else if (d.bdel) { const r = buyRows().flatMap(x => x[1]).find(x => x.k === t.closest('[data-buy]').dataset.buy); if (r && confirm('להסיר את ' + r.name + ' מהקניות? המלאי שלו יתאפס.')) clearBuy(r); }
    else if (d.cm) { priv.calc.mode = d.cm; render(); savePriv(p => { p.calc.mode = d.cm; }); }
    else if (d.kmv) { const L = catList(), i = L.indexOf(t.closest('[data-k]').dataset.k), j = i + +d.kmv; if (j < 0 || j >= L.length) return; [L[i], L[j]] = [L[j], L[i]];
      const empty = L.filter(c => !menu.some(m => m.cat === c)); priv.cats = empty; savePriv(p => { p.cats = empty; }); resort(L); }
    else if (d.kdel) { const c = t.closest('[data-k]').dataset.k; priv.cats = priv.cats.filter(x => x !== c); render(); savePriv(p => { p.cats = p.cats.filter(x => x !== c); }); }
    else if (t.id === 'newk') { const c = (prompt('שם הקטגוריה החדשה') || '').trim().slice(0, 40); if (!c || catList().includes(c)) return; priv.cats.push(c); render(); savePriv(p => { if (!p.cats.includes(c)) p.cats.push(c); }).then(() => toast('נוספה. עכשיו אפשר לבחור אותה בפריטים')); }
    else if (t.id === 'addbuy') { const name = $('#an').value.trim().slice(0, 60), cat = $('#ac').value; if (!name) { toast('צריך שם', true); return; }
      act(async () => { await DB.bar.saveProduct(pin, { id: 'u' + Date.now().toString(36), name, cat, price: Math.max(0, parseFloat($('#ap').value) || 0), stock: 0, mix: false, hide: false, sort: menu.some(m => m.cat === cat) ? Math.max(...menu.filter(m => m.cat === cat).map(m => m.sort)) : Math.max(0, ...menu.map(m => m.sort)) + 1, cup: $('#au').value || null }); }, 'נוסף: עכשיו ממלאים לו קנייה');
      priv.cats = priv.cats.filter(c => c !== cat); }
    else if (t.id === 'csv') csv();
    else if (t.id === 'newpin') { const np = $('#np').value.trim(); act(async () => { await DB.bar.changePin(pin, np); pin = np; localStorage.setItem('mendo_pin', np); defaultPin = false; }, 'ה-PIN הוחלף'); }
    else if (d.copyurl) U.copy(d.copyurl).then(() => toast('הועתק'));
    else if (t.id === 'snd') { sound = !sound; localStorage.setItem('mendo_sound', sound ? '1' : '0'); if (sound) beep(); render(); }
    else if (t.id === 'reset') { if (confirm('למחוק את כל ההזמנות? אי אפשר לשחזר.') && confirm('בטוח? זה מוחק גם את נתוני הסיכום.')) act(() => DB.bar.resetOrders(pin), 'ההזמנות נמחקו'); }
    else if (t.id === 'logout') { localStorage.removeItem('mendo_pin'); location.reload(); }
  });
  document.addEventListener('input', e => {
    const s = e.target;
    if (s.id === 'q') { search = s.value.replace(/\D/g, ''); render(); }
    if (s.id === 'fq') { fq = s.value; applyFq(); }
    if (s.type === 'range' && s.dataset.cc) { priv.calc.proj = +s.value; const b = s.parentElement.querySelector('b'); if (b) b.textContent = s.value; }
  });
  document.addEventListener('change', e => {
    const s = e.target, d = s.dataset;
    if (s.id === 'bimpf' && s.files[0]) { s.files[0].text().then(x => { bimp = parseBuy(x); render(); }); return; }
    if (s.id === 'impf' && s.files[0]) { s.files[0].text().then(x => { imp = parseImp(x); render(); }); return; }
    const mt = s.closest('[data-id]'), m = mt && menu.find(x => x.id === mt.dataset.id), zt = s.closest('[data-z]'), z = zt && mixers.find(x => x.id === zt.dataset.z);
    const ct = s.closest('[data-cup]'), cu = ct && cups.find(x => x.id === ct.dataset.cup);
    if (d.cupc && cu) { const v = Math.max(0, parseFloat(s.value) || 0); savePriv(p => { p.cupCosts[cu.id] = v; }).then(() => { toast('נשמר'); render(); }); return; }
    const bt = s.closest('[data-buy]');
    if (bt) { const r = buyRows().flatMap(x => x[1]).find(x => x.k === bt.dataset.buy); if (!r) return;
      commitLines(r, readLines(bt, r)); return; }
    if (d.csv && cu) { act(() => DB.bar.saveCup(pin, { id: cu.id, stock: Math.max(0, parseInt(s.value, 10) || 0) }), 'נשמר'); return; }
    if (d.f === 'cup' && m) { saveP({ ...m, cup: s.value || null }); return; }
    if (d.f && m) { const v = d.f === 'mix' ? s.checked : d.f === 'price' ? Math.max(0, parseFloat(s.value) || 0) : (s.value.trim() || m[d.f]); saveP({ ...m, [d.f]: v }); }
    else if (d.cost && m) { const v = Math.max(0, parseFloat(s.value) || 0); savePriv(p => { p.costs[m.id] = v; }).then(() => { toast('נשמר'); render(); }); }
    else if (d.stv && m) saveP({ ...m, stock: Math.max(0, parseInt(s.value, 10) || 0) });
    else if (d.zc && z) { const v = Math.max(0, parseFloat(s.value) || 0); savePriv(p => { p.mixCosts[z.id] = v; }).then(() => { toast('נשמר'); render(); }); }
    else if (d.zf && z) saveZ({ ...z, name: s.value.trim() || z.name });
    else if (d.zsv && z) saveZ({ ...z, stock: Math.max(0, parseInt(s.value, 10) || 0) });
    else if (d.kren) { const old = s.closest('[data-k]').dataset.k, nw = s.value.trim().slice(0, 40); if (!nw || nw === old) return;
      if (catList().includes(nw) && !confirm(`כבר יש קטגוריה "${nw}". לאחד אותן?`)) { s.value = old; return; }
      savePriv(p => { p.cats = p.cats.map(x => x === old ? nw : x).filter((x, i, a) => a.indexOf(x) === i); });
      act(async () => { for (const m of menu.filter(x => x.cat === old)) await DB.bar.saveProduct(pin, { ...m, cat: nw }); }, 'השם הוחלף'); }
    else if (d.cc) { const v = Math.min(Math.max(0, +s.value || 0), d.cc === 'share' ? 100 : 1e6); const set = c => { c[d.cc] = v; }; set(priv.calc); render(); savePriv(p => set(p.calc)); }
    else if (s.id === 'bitn' || s.id === 'bitl') act(() => DB.bar.updateSettings(pin, { bit_phone: $('#bitn').value.trim(), bit_link: $('#bitl').value.trim() }), 'נשמר');
  });
  document.addEventListener('keydown', e => {
    if (pin || !/^[0-9]$|^Backspace$|^Enter$/.test(e.key)) return;
    if (e.key === 'Enter') { if (typed) tryPin(typed); return; }
    typed = e.key === 'Backspace' ? typed.slice(0, -1) : (typed + e.key).slice(0, 8); pinView();
  });

  let started = false;
  async function start() {
    if (started) return refresh(); started = true;
    DB.subscribe(() => refresh(), { allOrders: true });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); else if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); }); // יציאה מהאפליקציה שומרת מה שהוקלד
    setInterval(refresh, 30000); // גיבוי אם חיבור הזמן-אמת נפל
    await refresh();
  }
  U.initTheme($('#thb'));
  if (pin) tryPin(pin); else pinView();
})();
