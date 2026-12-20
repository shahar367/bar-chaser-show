// דוח לאחראים בבר: תמונה אחת לשליחה (קנבס, בלי ספריות) וטקסט לווטסאפ. החלוקה: הכנסות פחות עובדים, מע״מ ועלויות, והנטו באחוזים.
window.BarReport = (function () {
  const { ils, toast } = U, W = 1080, P = 72;
  const INK = '#3a2205', MUT = '#85775f', ACC = '#e08a00', LINE = '#e3d7c0', BG = '#f8f3e9', CARD = '#fffdf8', OK = '#1f7a4d';
  const day = M => { const o = M.st.pd[M.st.pd.length - 1]; return new Date(o ? o.created_at : Date.now()).toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric', year: 'numeric' }); };
  const left = x => x.r.kind === 's' ? (x.bottle ? (Math.round(x.left / x.bottle * 10) / 10) + ' בקבוקים' : Math.round(x.left / 100) / 10 + ' ליטר') : Math.floor(x.left + 1e-6) + (x.r.kind === 'c' ? ' יח׳' : x.r.k === 'p:sg' ? ' כוסות' : ' מנות');
  // הזמנות: ממוצע וכמה פריטים בכל הזמנה
  const ordRows = M => { const n = M.st.pd.length; if (!n) return []; const q = M.st.pd.map(o => o.items.reduce((a, i) => a + i.qty, 0)), c = k => q.filter(k).length, all = q.reduce((a, b) => a + b, 0);
    return [['ממוצע להזמנה', ils(M.rev / n)], ['פריטים להזמנה, בממוצע', String(Math.round(all / n * 10) / 10)], ...[['הזמנות של פריט אחד', c(x => x === 1)], ['הזמנות של 2 פריטים', c(x => x === 2)], ['הזמנות של 3 פריטים ומעלה', c(x => x > 2)]].filter(x => x[1]).map(([a, v]) => [a, `${v} (${Math.round(v / n * 100)}%)`])]; };
  function draw(M, gifts) {
    const c = document.createElement('canvas'), g = c.getContext('2d'); let y = 0;
    const font = (s, w) => { g.font = `${w || 400} ${s}px Heebo, sans-serif`; };
    const R = (t, yy, s, w, col, x = W - P) => { font(s, w); g.fillStyle = col || INK; g.textAlign = 'right'; g.fillText(t, x, yy); };
    const L = (t, yy, s, w, col, x = P) => { font(s, w); g.fillStyle = col || INK; g.textAlign = 'left'; g.fillText(t, x, yy); };
    const hr = (yy, col, h) => { g.fillStyle = col || LINE; g.fillRect(P, yy, W - 2 * P, h || 2); };
    const fit = (t, max) => { while (g.measureText(t).width > max && t.length > 3) t = t.slice(0, -2) + '…'; return t; };
    const row = (a, b) => { R(a, y, 34); L(b, y, 34, 700); y += 58; };
    const head = t => { y += 46; R(t, y, 40, 900); y += 22; hr(y, INK, 3); y += 56; };
    const paint = () => {
      g.direction = 'rtl'; g.textBaseline = 'alphabetic'; g.fillStyle = BG; g.fillRect(0, 0, W, c.height);
      y = 128; R('מנדו בר', y, 84, 900); L(day(M), y, 34, 500, MUT); y += 52; R('סיכום הערב', y, 36, 500, MUT); y += 52;
      // התוצאה
      const rows = [['נכנס מ-' + M.st.pd.length + ' הזמנות', ils(M.rev)], ...(M.gift ? [['הקרקס קנה מהבר', ils(M.gift)], ['סך ההכנסות', ils(M.income), 1]] : []), ['פחות עובדים', ils(M.staff)], [`פחות מע״מ (${M.vatP}%)`, ils(M.vat)], ['פחות עלויות' + (M.gift && !M.close.length ? ' (נצרך + בקבוקי הקרקס)' : ''), ils(M.cost)], ['נטו', ils(M.net), 1], [`${M.shareP}% לשחר`, ils(M.share)]];
      const h = 76 + rows.length * 60 + 130; g.fillStyle = CARD; g.strokeStyle = LINE; g.lineWidth = 2; g.beginPath(); g.rect(P - 24, y, W - 2 * P + 48, h); g.fill(); g.stroke();
      y += 74; rows.forEach(([a, b, k]) => { if (k) hr(y - 42); R(a, y, 36, k ? 900 : 400); L(b, y, 36, 700); y += 60; });
      hr(y - 22, INK, 3); y += 74; R(`${100 - M.shareP}% לבר`, y, 48, 900); L(ils(M.bar), y + 6, 92, 900, M.bar < 0 ? '#b3261e' : OK); y += 72;
      // תשלומים
      head('איך שילמו'); const bw = W - 2 * P, b = M.rev ? Math.round(bw * M.bit / M.rev) : 0;
      g.fillStyle = ACC; g.fillRect(W - P - b, y - 30, Math.max(0, b - 3), 34); g.fillStyle = '#b9a98a'; g.fillRect(P, y - 30, bw - b, 34); y += 54;
      R('ביט ' + ils(M.bit), y, 34, 700); L('מזומן ' + ils(M.cash), y, 34, 700); y += 28;
      const O = ordRows(M); if (O.length) { head('ההזמנות: ' + M.st.pd.length); O.forEach(([a, b]) => row(a, b)); y -= 20; }
      // מכירות
      const S = Object.entries(M.st.per).sort((a, z) => z[1].r - a[1].r), mx = S.length ? S[0][1].r : 1; head('מה נמכר');
      S.forEach(([n, v]) => { font(32); R(fit(n, 330), y, 32); R(String(v.q), y, 32, 700, INK, W - P - 365); const full = 320, w = Math.max(4, full * v.r / mx), x = W - P - 435; g.fillStyle = ACC; g.fillRect(x - w, y - 23, w, 24); L(ils(v.r), y, 32, 700); y += 52; });
      // קניות
      if (M.close.length) { head('מה לא חזר'); M.close.forEach(x => row(x.n, ils(x.c))); hr(y - 40); y += 6; row('סך העלויות', ils(M.cost)); }
      else if (M.spent) { head('לאן הלכו הקניות'); row('נקנה לבר', ils(M.spent)); row('נצרך בערב', ils(M.stockUsed)); if (M.gift) row('הקרקס קנה מהבר: ' + gifts.map(x => x.name).join(', '), ils(M.gift)); row('נשאר בבר, לפי מחיר קנייה', ils(M.left));
        if (M.waste.n) { R(`"נצרך" כולל ${M.waste.n} כוסות סנגריה שבושלו ולא נמכרו (${ils(M.waste.v)}).`, y, 27, 400, MUT); y += 40; } }
      // מלאי, שתי עמודות
      const I = M.close.length ? [] : M.L.filter(x => x.r.k !== 'p:sg' && x.left >= 1), col = (W - 2 * P - 56) / 2, half = Math.ceil(I.length / 2);
      if (I.length) { head('מה נשאר בבר'); const y0 = y; I.forEach((x, i) => { const k = i < half ? 0 : 1, right = W - P - k * (col + 56), yy = y0 + (i - k * half) * 50; font(29); R(fit(x.r.name, col - 190), yy, 29, 400, INK, right); L(left(x), yy, 29, 700, INK, right - col); }); y = y0 + half * 50; }
      if (M.gift) { y += 20; hr(y); y += 54; R(`ההכנסות כוללות ${ils(M.gift)} שהקרקס מעביר לבר על הבקבוקים.`, y, 30, 700); y += 10; }
      y += 64;
    };
    c.width = W; c.height = 10; paint(); c.height = Math.ceil(y); paint(); return c;
  }
  function text(M, gifts) {
    return [`*מנדו בר, סיכום הערב ${day(M)}*`, '', `נכנס: ${ils(M.rev)} (${M.st.pd.length} הזמנות)`, `ביט ${ils(M.bit)}, מזומן ${ils(M.cash)}`, ...(M.st.pd.length ? [`ממוצע להזמנה: ${ils(M.rev / M.st.pd.length)}`] : []), ...(M.gift ? [`הקרקס קנה מהבר: ${ils(M.gift)} (${gifts.map(x => x.name).join(', ')})`, `סך ההכנסות: ${ils(M.income)}`] : []), '', `עובדים: ${ils(M.staff)}`, `מע״מ (${M.vatP}%): ${ils(M.vat)}`, `עלויות: ${ils(M.cost)}`, `*נטו: ${ils(M.net)}*`, `${M.shareP}% לשחר: ${ils(M.share)}`, `*${100 - M.shareP}% לבר: ${ils(M.bar)}*`,
      ...(M.close.length ? ['', 'מה לא חזר:', ...M.close.map(x => `${x.n}: ${ils(x.c)}`)] : M.spent ? ['', `נקנה ב-${ils(M.spent)}, ונשאר בבר מלאי בשווי ${ils(M.left)}.`] : [])].join('\n');
  }
  async function open(M, gifts) {
    try { await Promise.all([400, 500, 700, 900].map(w => document.fonts.load(w + ' 30px Heebo', 'אב12₪'))); } catch (e) {}
    const blob = await new Promise(r => draw(M, gifts).toBlob(r, 'image/png')), url = URL.createObjectURL(blob), name = 'mendo-bar-' + day(M).replace(/\./g, '-') + '.png';
    const file = new File([blob], name, { type: 'image/png' }), can = navigator.canShare && navigator.canShare({ files: [file] });
    const m = document.createElement('div'); m.className = 'modal rep';
    m.innerHTML = `<div class="in" role="dialog" aria-label="דוח לאחראים"><h3>דוח לאחראים בבר</h3><img alt="סיכום הערב: לבר ${ils(M.bar)}" src="${url}"><div class="acts">${can ? '<button class="big full" data-r="share">שליחה</button>' : ''}<div class="two"><button class="big ${can ? 'ghost ' : ''}full" data-r="save">הורדת התמונה</button><button class="big ghost full" data-r="text">העתקת טקסט</button></div><button class="big ghost full" data-r="x">סגירה</button></div></div>`;
    document.body.appendChild(m);
    const close = () => { m.remove(); URL.revokeObjectURL(url); document.removeEventListener('keydown', esc); }, esc = e => { if (e.key === 'Escape') close(); }; document.addEventListener('keydown', esc);
    m.addEventListener('click', async e => { const b = e.target.closest('[data-r]'), r = b && b.dataset.r;
      if (e.target === m || r === 'x') close();
      else if (r === 'share') { try { await navigator.share({ files: [file] }); } catch (x) { if (x.name !== 'AbortError') toast('השליחה נכשלה, אפשר להוריד את התמונה', true); } }
      else if (r === 'save') { const a = document.createElement('a'); a.href = url; a.download = name; a.click(); }
      else if (r === 'text') toast(await U.copy(text(M, gifts)) ? 'הטקסט הועתק' : 'ההעתקה נכשלה'); });
  }
  return { open, draw, text };
})();
