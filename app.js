// מסך לקוח: תפריט בטאבים, בחירת מיקסרים, תשלום, מספר הזמנה
(function () {
  const { esc, ils, toast, fmtPhone } = U;
  const $ = s => document.querySelector(s);
  let menu = [], mixers = [], settings = {}, order = null, unsubOrder = null, pick = null, catSel = null;
  let cart = JSON.parse(localStorage.getItem('mendo_cart') || '{}'); // {'pid' | 'pid|zid': qty}
  let mine = JSON.parse(localStorage.getItem('mendo_mine') || '[]');  // [{id,number}]
  const saveCart = () => localStorage.setItem('mendo_cart', JSON.stringify(cart));
  const item = k => menu.find(m => m.id === k.split('|')[0]);
  const mixer = k => mixers.find(z => z.id === k.split('|')[1]);
  const nm = k => { const m = item(k), z = mixer(k); return (m ? m.name : '?') + (z ? ' ' + z.name : ''); };
  const used = id => Object.entries(cart).reduce((s, [k, q]) => s + (k.split('|')[0] === id ? q : 0), 0);
  const usedZ = id => Object.entries(cart).reduce((s, [k, q]) => s + (k.split('|')[1] === id ? q : 0), 0);
  const sum = () => Object.entries(cart).reduce((s, [k, q]) => s + q * (item(k) ? item(k).price : 0), 0);
  const count = () => Object.values(cart).reduce((a, b) => a + b, 0);
  const vis = () => menu.filter(m => !m.hide);
  const cats = () => [...new Set(vis().map(m => m.cat))];
  const route = () => location.hash.slice(1);
  const bitLink = () => /^https:\/\//.test(settings.bit_link || '') ? settings.bit_link : '';
  const go = h => { location.hash = h; };

  function render() {
    const r = route(), isMenu = !r;
    $('#hero').classList.toggle('small', !isMenu);
    $('#sub').textContent = isMenu ? (settings.is_open ? 'מקישים על משקה והוא נכנס להזמנה' : '') : '';
    $('#bar').style.display = isMenu ? 'block' : 'none';
    window.onscroll = null;
    if (r === 'pay') payView(); else if (r.startsWith('order/')) doneView(); else menuView();
  }

  let cq = ''; // חיפוש: מסנן בזמן כתיבה
  function applyCq() { const q = cq.trim(); let h2 = null, any = false; const done = () => { if (h2) h2.style.display = any ? '' : 'none'; };
    [...$('#view').children].forEach(e => { if (e.tagName === 'H2') { done(); h2 = e; any = false; } else if (e.classList.contains('row')) { const ok = !q || (e.textContent + ' ' + (h2 ? h2.textContent : '')).includes(q); e.style.display = ok ? '' : 'none'; if (ok) any = true; } });
    done(); const none = $('#cqn'); if (none) none.style.display = q && !$('#view .row:not([style*="none"])') ? '' : 'none'; }
  function menuView() {
    const cs = cats(); if (catSel && !cs.includes(catSel)) catSel = null;
    let h = settings.is_open ? '' : '<div class="closed">הבר סגור כרגע להזמנות</div>';
    h += `<input id="cq" type="search" class="fq" placeholder="חיפוש משקה..." value="${esc(cq)}" autocomplete="off" aria-label="חיפוש">`;
    h += `<nav class="cats" id="cats" role="group" aria-label="קטגוריות"><button data-cat="" class="${catSel ? '' : 'on'}" aria-pressed="${!catSel}">הכל</button>${cs.map(c => `<button data-cat="${esc(c)}" class="${catSel === c ? 'on' : ''}" aria-pressed="${catSel === c}">${esc(c)}</button>`).join('')}</nav>`;
    h += cs.filter(c => !catSel || c === catSel).map((c, i) => `<h2 id="c${i}">${esc(c)}</h2>` + vis().filter(m => m.cat === c).map(m => {
      const q = used(m.id), out = m.stock <= 0;
      return `<div class="row${q ? ' has' : ''}${out ? ' out' : ''}" id="r-${esc(m.id)}" data-add="${esc(m.id)}" tabindex="0" role="button" aria-label="הוספת ${esc(m.name)}">
        <span class="n">${esc(m.name)}${m.mix ? '<small>עם מיקסר לבחירה</small>' : ''}</span><span class="p">${m.price} ₪</span>
        ${q ? `${m.mix ? '' : `<button class="minus" data-sub="${esc(m.id)}" aria-label="הורדה">−</button>`}<span class="cnt">${q}</span>` : '<span class="plus" aria-hidden="true">+</span>'}</div>`;
    }).join('')).join('');
    const recent = mine.slice(-3).reverse();
    if (recent.length) h += `<div class="mine"><div class="note">ההזמנות שלי</div>${recent.map(o => `<a href="#order/${esc(o.id)}"><span>הזמנה ${o.number}</span><span>‹</span></a>`).join('')}</div>`;
    if (pick) h += mixModal();
    const fc = document.activeElement && document.activeElement.id === 'cq';
    $('#view').innerHTML = h.replace('</nav>', '</nav><p class="note" id="cqn" style="display:none;text-align:center">לא נמצא משקה כזה</p>'); applyCq();
    if (fc) { const q = $('#cq'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
    const nav = $('#cats'), on = nav && catSel && nav.querySelector('.on'); // הכפתור הנבחר נשאר בטווח הראייה
    if (on) nav.scrollLeft += on.getBoundingClientRect().left + on.offsetWidth / 2 - (nav.getBoundingClientRect().left + nav.clientWidth / 2);
    const t = sum(), n = count();
    $('#tot').innerHTML = n ? `${t} ₪<small>${n} פריטים</small>` : '<small>ההזמנה ריקה</small>';
    $('#go').disabled = !t || !settings.is_open;
  }

  function mixModal() {
    const m = item(pick); if (!m) { pick = null; return ''; }
    return `<div class="modal" id="mm"><div class="in"><h3>${esc(m.name)} עם…</h3><p class="note">${m.price} ₪ לכוס · אפשר לבחור כמה מיקסרים, כל אחד כוס נפרדת</p>
      ${mixers.filter(z => !z.hide).map(z => { const k = m.id + '|' + z.id, q = cart[k] || 0;
        return z.stock <= 0 ? `<div class="mxr" style="opacity:.4"><span>${esc(z.name)}</span><span class="note">אזל</span></div>`
          : `<div class="mxr"><span>${esc(z.name)}</span><button class="minus" data-mx="${esc(k)}" data-d="-1" aria-label="פחות">−</button><b>${q}</b><button class="plus" data-mx="${esc(k)}" data-d="1" aria-label="עוד">+</button></div>`; }).join('')}
      <button class="big full" id="mxok" style="margin-top:14px">סיום</button></div></div>`;
  }

  function payView() {
    if (!count()) return go('');
    const t = sum(), bitOk = !!(bitLink() || (settings.bit_phone || '').replace(/\D/g, ''));
    $('#view').innerHTML = `<div class="sheet"><div class="note">סה״כ לתשלום</div><div class="amt">${t} ₪</div>
      <div class="lines">${Object.entries(cart).map(([k, q]) => `<div><span>${q}× ${esc(nm(k))}</span><span>${q * item(k).price} ₪</span></div>`).join('')}</div>
      ${settings.is_open ? '' : '<div class="closed">הבר סגור כרגע להזמנות</div>'}
      <div class="pay"><button class="big ghost" data-pay="cash" ${settings.is_open ? '' : 'disabled'}>מזומן</button>${bitOk ? `<button class="big" data-pay="bit" ${settings.is_open ? '' : 'disabled'}>ביט</button>` : ''}</div>
      <button class="chip" data-go-hash="" style="margin-top:14px">חזרה לעריכה</button><p class="note">לא נאסף שום מידע אישי</p></div>`;
  }

  function doneView() {
    const o = order;
    if (!o) { $('#view').innerHTML = `<div class="sheet"><p>ההזמנה לא נמצאה</p><button class="big ghost full" data-go-hash="">לתפריט</button></div>`; return; }
    const phone = fmtPhone(settings.bit_phone), link = bitLink();
    let h = `<div class="sheet"><div class="note">מספר ההזמנה שלך</div><div class="ord">${o.number}</div>`;
    if (o.cancelled_at) h += '<div class="closed">ההזמנה בוטלה</div>';
    else {
      if (!o.paid_method) {
        if (o.requested_method === 'bit') {
          h += `<p style="font-size:17px">להעביר בביט <b>${o.total} ₪</b>${phone ? `<br>למספר <b dir="ltr">${esc(phone)}</b>` : ''}</p>`;
          h += link ? `<a class="big full" href="${esc(link)}" target="_blank" rel="noopener" data-bitlink>פתיחת ביט לתשלום</a><p class="note">ביט נפתח ישר על התשלום לבר. הסכום מועתק, נשאר להדביק אותו.</p><button class="big ghost full" data-copy="${o.total}">העתקה של הסכום</button>`
            : `<button class="big full" data-copy="${esc((settings.bit_phone || '').replace(/\D/g, ''))}">העתקה של המספר</button>`;
          h += '<p class="note">אחרי ההעברה מראים את המסך לברמן.</p>';
        } else h += `<p style="font-size:17px">תשלום במזומן: <b>${o.total} ₪</b> אצל הברמן</p>`;
      }
      const s = o.served_at ? 3 : o.paid_method ? 2 : 1;
      h += `<div class="steps"><span class="on">התקבלה</span><span class="${s >= 2 ? 'on' : ''}">שולם${o.paid_method ? (o.paid_method === 'bit' ? ' · ביט' : ' · מזומן') : ''}</span><span class="${s >= 3 ? 'on' : ''}">הוגש</span></div>`;
    }
    h += `<p class="note" style="margin-top:12px">${o.items.map(i => `${i.qty}× ${esc(i.name)}`).join(' · ')}</p><button class="big ghost full" data-go-hash="">הזמנה חדשה</button></div>`;
    $('#view').innerHTML = h;
  }

  async function refresh() {
    try { const d = await DB.load(); menu = d.products; mixers = d.mixers; settings = d.settings; } catch (e) { toast('בעיית חיבור, מנסים שוב…', true); }
    const r = route();
    if (r.startsWith('order/')) { try { order = await DB.getOrder(r.slice(6)); } catch (e) {} }
    for (const k of Object.keys(cart)) { const m = item(k); if (!m || m.hide || (k.includes('|') && !mixer(k))) delete cart[k]; }
    const ae = document.activeElement; render(); if (ae && ae.id && document.getElementById(ae.id)) document.getElementById(ae.id).focus();
  }

  async function onRoute() {
    const r = route();
    if (unsubOrder) { unsubOrder(); unsubOrder = null; }
    if (r.startsWith('order/')) { order = null; unsubOrder = DB.subscribe(() => refresh(), { orderId: r.slice(6) }); }
    await refresh(); scrollTo(0, 0);
  }

  async function pay(method) {
    document.querySelectorAll('[data-pay]').forEach(b => (b.disabled = true));
    const total = sum();
    if (method === 'bit' && bitLink()) U.copy(String(total)); // מעתיקים את הסכום כבר בלחיצה (מחווה של המשתמש)
    try {
      const items = Object.entries(cart).map(([k, q]) => ({ pid: k.split('|')[0], zid: k.split('|')[1] || null, qty: q }));
      const r = await DB.placeOrder(items, method);
      mine.push({ id: r.id, number: r.number }); mine = mine.slice(-20); localStorage.setItem('mendo_mine', JSON.stringify(mine));
      cart = {}; saveCart(); go('order/' + r.id);
    } catch (e) { toast(e.message, true); await refresh(); }
  }

  document.addEventListener('click', e => {
    if (e.target.id === 'mm') { pick = null; render(); return; }
    const t = e.target.closest('button,a,[data-add]'); if (!t) return; const d = t.dataset;
    if (d.goHash != null) { go(d.goHash); return; }
    if (d.cat != null) { catSel = d.cat || null; render(); return; }
    if (d.mx) {
      const k = d.mx, m = item(k), z = mixer(k);
      if (+d.d > 0 && (used(m.id) >= m.stock || usedZ(z.id) >= z.stock)) return toast('לא נשאר מספיק במלאי', true);
      const q = (cart[k] || 0) + +d.d; q > 0 ? cart[k] = q : delete cart[k]; saveCart(); render(); return;
    }
    if (t.id === 'mxok') { pick = null; render(); return; }
    if (d.sub) { e.stopPropagation(); const q = (cart[d.sub] || 0) - 1; q > 0 ? cart[d.sub] = q : delete cart[d.sub]; saveCart(); render(); return; }
    if (d.add) {
      const m = item(d.add); if (!m || m.stock <= 0) return;
      if (!settings.is_open) return toast('הבר סגור כרגע להזמנות', true);
      if (m.mix) { pick = m.id; render(); return; }
      if (used(m.id) >= m.stock) return toast('לא נשאר מספיק במלאי', true);
      cart[m.id] = (cart[m.id] || 0) + 1; saveCart(); render(); document.getElementById('r-' + m.id)?.classList.add('flash'); toast('נוסף: ' + m.name); return;
    }
    if (d.pay) { pay(d.pay); return; }
    if (d.copy) { U.copy(d.copy).then(ok => toast(ok ? 'הועתק' : 'להעתיק ידנית: ' + d.copy, !ok)); return; }
    if (d.bitlink != null && order) U.copy(String(order.total)).then(ok => ok && toast('הסכום הועתק'));
  });
  $('#go').addEventListener('click', () => go('pay'));
  document.addEventListener('input', e => { if (e.target.id === 'cq') { cq = e.target.value; applyCq(); } });
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset && e.target.dataset.add) e.target.click(); });
  window.addEventListener('hashchange', onRoute);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  setInterval(() => { if (route().startsWith('order/') && order && !order.served_at && !order.cancelled_at) refresh(); }, 20000);
  U.initTheme($('#thb'));
  DB.subscribe(() => refresh());
  onRoute();
  if (mine.length) Promise.all(mine.map(o => DB.getOrder(o.id).then(x => x ? o : null))).then(L => { const k = L.filter(Boolean); if (k.length < mine.length) { mine = k; localStorage.setItem('mendo_mine', JSON.stringify(mine)); render(); } }).catch(() => {});
})();
