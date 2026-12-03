/* canvas-board エンジン。scripts/build.py が <!-- BOARD:ENGINE:BEGIN --> 〜 END の間に埋め込む（直接編集しない）。
   内容のスクリプトは、ここで定義する部品（UL・T・SHOT など）でカードを書き、最後に renderBoard({...}) を呼ぶ。
   書き方は references/data-format.md。ここで宣言している名前は、内容のスクリプトで宣言し直さない */

// ===== 部品（DADS のマークアップ）。内容のスクリプトから使う =====
// check.py は JS の中の dads-heading も見るので、data-size は必ず文字どおりの値で書く（${…} にしない）
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const BOARD_SPACING = { 4: 'data-spacing="4"', 8: 'data-spacing="8"', 12: 'data-spacing="12"' };
const BOARD_HSIZE = { 16: 'data-size="16"', 18: 'data-size="18"', 20: 'data-size="20"', 24: 'data-size="24"', 28: 'data-size="28"', 32: 'data-size="32"' };
const BOARD_BLOCK = /^\s*<(p|ul|ol|dl|div|figure|pre|table|h[1-6])\b/;
const UL = (items, spacing = 4) => `<ul class="dads-list" data-spacing="4">${items.map(t => `<li>${t}</li>`).join('')}</ul>`.replace('data-spacing="4"', BOARD_SPACING[spacing] || BOARD_SPACING[4]);
const OL = (items, spacing = 4) => `<ul class="dads-list" data-marker="number" data-spacing="4">${items.map((t, i) => `<li><span>${i + 1}. </span>${t}</li>`).join('')}</ul>`.replace('data-spacing="4"', BOARD_SPACING[spacing] || BOARD_SPACING[4]);
const DL = (pairs, bullet) => `<dl class="dads-description-list"${bullet ? ' data-marker="bullet"' : ''}>${pairs.map(([k, v]) => `<div class="dads-description-list__item"><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
const T = (head, rows, opt = {}) => {
  const rowHeader = opt.rowHeader !== false;
  const label = opt.label || `${head.map(h => String(h).replace(/<[^>]+>/g, '')).join('・')}の表`;
  const cell = (c, i) => i === 0 && rowHeader ? `<th class="dads-table__row-header" scope="row">${c}</th>` : `<td>${c}</td>`;
  return `<div class="doc-scroll" tabindex="0" role="region" aria-label="${esc(label)}"><figure class="dads-table" data-size="dense"><table class="dads-table__table" data-cell-border="bottom" data-width="full"><thead><tr>${head.map(h => `<th class="dads-table__col-header" scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(cell).join('')}</tr>`).join('')}</tbody></table></figure></div>`;
};
const CHIP = (text, color = 'gray', style = 'filled-1') => `<span class="dads-chip-label" data-style="${style}" data-color="${color}">${text}</span>`;
const H = (level, size, text) => `<div class="dads-heading" data-size="20"><h${level} class="dads-heading__heading">${text}</h${level}></div>`.replace('data-size="20"', BOARD_HSIZE[size] || BOARD_HSIZE[20]);
const P = html => `<p>${html}</p>`;
const NOTE = html => `<p class="doc-note">${html}</p>`;
const PANEL = html => `<div class="doc-panel">${BOARD_BLOCK.test(html) ? html : `<p>${html}</p>`}</div>`;
const INFO = (title, html) => `<div class="info-box"><p class="info-box__title">${title}</p>${BOARD_BLOCK.test(html) ? html : `<p>${html}</p>`}</div>`;
const REC = (html, title = '推奨') => `<div class="rec-box"><p class="rec-box__title">${title}</p><p>${html}</p></div>`;
// 決めることの案。items は [['A', '説明'], …]。見出しは「案 A」
const OPTS = items => DL(items.map(([k, v]) => [`案 ${k}`, v]));
const CODE = text => `<pre><code>${esc(text)}</code></pre>`;

// キャプチャに目印（番号付きの枠）を重ねる。marks の要素は { n, x, y, w, h, to, no }。
// x・y・w・h は画像に対する %。撮るときに要素の getBoundingClientRect() を測った値を使う（目分量で置かない）。
// to は線を引く先のカード id。'A5' か [id, 位置, 出し方]。位置は枠の高さの割合（省略時は等間隔）。
// 出し方：省略で枠の横から水平に出す／'down' は枠の下から画像の下の溝へ下ろす／'up40' 'dn60' は枠の上・下から画像の高さ 40%・60% まで動かしてから横へ出す（位置は枠の幅の割合）
// no: true は「変更なし」などの灰色の点線の枠。目印があるキャプチャは、すぐ下に目印の無い原本も出す（opt.orig: false で出さない）
const BOARD_IMAGES_USED = new Set();
const BOARD_MARKS = [];
function SHOT(file, caption, marks = [], opt = {}) {
  BOARD_IMAGES_USED.add(file);
  const plain = String(caption).replace(/<[^>]+>/g, '');
  const to = m => (m.to || []).map((t, i, a) => Array.isArray(t) ? [t[0], t[1] ?? (i + 1) / (a.length + 1), t[2]] : [t, (i + 1) / (a.length + 1)])
    .map(([id, at, route]) => `${id}@${at}@${route || ''}`).join(',');
  const mk = marks.map(m => `<div class="mk${m.no ? ' is-no' : ''}" data-n="${esc(m.n)}" data-to="${to(m)}" style="left:${m.x}%;top:${m.y}%;width:${m.w}%;height:${m.h}%"><span>${esc(m.n)}</span></div>`).join('');
  const fig = (inner, cap, alt, orig) => `<figure class="shot${orig ? ' is-orig' : ''}"><div class="shot__frame"><img data-board-img="${esc(file)}" alt="${esc(alt)}" draggable="false">${inner}</div><figcaption class="dads-u-dns-16N-130">${cap}<span data-board-open="${esc(file)}"></span></figcaption></figure>`;
  BOARD_MARKS.push({ file, caption: plain, marks: marks.map(({ n, x, y, w, h, no }) => ({ n: String(n), x, y, w, h, no: !!no })) });
  const withOrig = marks.length && opt.orig !== false;
  return fig(mk, caption, plain, false) + (withOrig ? fig('', `原本（目印なし）：${caption}`, `${plain}（原本）`, true) : '');
}
// 目印の説明。items は [[番号, 説明], …]。灰色の番号にするなら [番号, 説明, { no: true }] か opt.no
const MARKS = (items, opt = {}) => `<ul class="marks">${items.map(([n, t, o]) => `<li><span class="nb${(o && o.no) || opt.no ? ' is-no' : ''}">${esc(n)}</span><span>${t}</span></li>`).join('')}</ul>`;
// ER 図のエンティティ。cols の要素は [列名, 型, 印, 補足] か '列名|印|補足'。印は PK・FK・UK（UK1・UK2 は番号が同じ列で複合一意）と erTags のキー
const E = (name, note, cols, tone) => ({ name, note, cols, tone });

function renderBoard(cfg) { BoardEngine.render(cfg); }

// ===== エンジン =====
const BoardEngine = (() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const world = $('world'), wires = $('wires'), vp = $('vp'), bar = $('bar');
  const AUDIT = new URLSearchParams(location.search).has('audit');
  const EMBED = window.BOARD_IMAGES || {};
  const BASE_TITLE = document.title;
  const C = { SEC_GAP_X: 240, SEC_GAP_Y: 200, COL_GAP: 240, GAP: 56, HEAD_GAP: 40, GRID_GAP_X: 80, CARD_W: 600, C4_W: 380, DETAIL_GAP: 32, TLDR_W: 1600 };
  const ERC = { GAP_Y: 36, STUB: 44, LANE: 12, GUT_MIN: 140 };
  let B = null, view = null, rendered = false;
  const ELS = {}, SECT = {}, SIZES = {}, opened = {};
  const WIRES = [], RELS = [];
  const PROBLEMS = { errors: [], warnings: [] };
  const JS_ERRORS = [];
  let s = 1, tx = 0, ty = 0;

  const note = (level, msg) => { const m = (view ? `[${view.id}] ` : '') + msg; const list = level === 'error' ? PROBLEMS.errors : PROBLEMS.warnings; if (!list.includes(m)) list.push(m); console[level === 'error' ? 'error' : 'warn']('canvas-board:', m); };
  const strip = h => String(h ?? '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  const place = (el, x, y) => { el.style.left = x + 'px'; el.style.top = y + 'px'; };
  // 要素の位置を base の座標で返す（拡大の影響を受けない offset 系で測る。途中の枠線の太さも足す）
  function boxIn(el, base) {
    let x = 0, y = 0, e = el;
    while (e && e !== base) { x += e.offsetLeft; y += e.offsetTop; const p = e.offsetParent; if (p && p !== base) { x += p.clientLeft; y += p.clientTop; } e = p; }
    return { x, y, w: el.offsetWidth, h: el.offsetHeight };
  }
  const svg = (tag, attrs) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, v)); return e; };
  const GC = g => (B.groups[g] && B.groups[g].color) || 'var(--color-neutral-solid-gray-536)';
  const edgeOf = c => c.edge || GC(c.group);
  const imgSrc = f => EMBED[f] || `${B.imageDir}/${f}`;

  if (AUDIT) {
    window.addEventListener('error', e => JS_ERRORS.push(`${e.message}（${(e.filename || '').split('/').pop()}:${e.lineno}）`));
    setTimeout(() => { if (!rendered) writeReport({ errors: ['renderBoard が呼ばれなかった（内容のスクリプトのエラー？）', ...JS_ERRORS], warnings: [], views: [], shots: [] }); }, 15000);
  }

  // ---------- 設定 ----------
  function normalize(cfg) {
    const cards = {};
    (cfg.cards || []).forEach(c => {
      if (!c || !c.id) { PROBLEMS.errors.push(`id の無いカードがある：${strip(JSON.stringify(c)).slice(0, 80)}`); return; }
      if (cards[c.id]) PROBLEMS.errors.push(`カードの id「${c.id}」が重複している`);
      cards[c.id] = c;
    });
    const views = (cfg.views && cfg.views.length ? cfg.views : [{ id: 'all', label: '全体', rows: cfg.rows || [] }]).map(v => ({ ...v, rows: (v.rows || []).map(r => Array.isArray(r) ? r : [r]) }));
    const seen = new Set();
    views.forEach(v => {
      if (seen.has(v.id)) PROBLEMS.errors.push(`ボードの id「${v.id}」が重複している`); seen.add(v.id);
      v.rows.forEach((row, i) => row.forEach((sec, j) => { if (!sec.id) sec.id = `${v.id}-${i + 1}-${j + 1}`; }));
    });
    return { ...cfg, cards, views, links: cfg.links || [], ers: cfg.ers || {}, erTags: cfg.erTags || {}, groups: cfg.groups || {}, imageDir: cfg.imageDir || 'captures' };
  }
  function card(id, where) {
    const c = B.cards[id];
    if (!c) note('error', `${where}が参照するカード「${id}」が cards に無い`);
    return c;
  }

  // ---------- 読み込み（フォントと画像の大きさが決まってから配置する。後から高さが変わるとカードが重なる） ----------
  function loadFonts() {
    if (!document.fonts) return Promise.resolve();
    const all = Promise.all(['400 16px "Noto Sans JP"', '700 16px "Noto Sans JP"', '400 16px "Noto Sans Mono"', '700 16px "Noto Sans Mono"']
      .map(f => document.fonts.load(f, 'あA0').catch(() => null))).then(() => document.fonts.ready);
    return Promise.race([all, new Promise(r => setTimeout(r, 3000))]);
  }
  function loadImages() {
    return Promise.all([...BOARD_IMAGES_USED].map(f => new Promise(res => {
      const im = new Image();
      im.onload = () => { SIZES[f] = [im.naturalWidth, im.naturalHeight]; res(); };
      im.onerror = () => { SIZES[f] = null; res(); };
      im.src = imgSrc(f);
    })));
  }
  function hydrate(el) {
    el.querySelectorAll('img[data-board-img]').forEach(img => {
      const f = img.dataset.boardImg, sz = SIZES[f];
      if (sz) { img.src = imgSrc(f); img.width = sz[0]; img.height = sz[1]; img.style.aspectRatio = `${sz[0]} / ${sz[1]}`; return; }
      const miss = document.createElement('span'); miss.className = 'shot__missing'; miss.textContent = `画像が見つからない：${B.imageDir}/${f}`; img.replaceWith(miss);
    });
    el.querySelectorAll('[data-board-open]').forEach(sp => {
      const f = sp.dataset.boardOpen;
      // 埋め込んだ画像（data URI）は新しいタブで開けないので、リンクを出さない
      sp.innerHTML = !EMBED[f] && SIZES[f] ? ` ・ <a class="dads-link" href="${esc(imgSrc(f))}" target="_blank" rel="noopener">原寸で開く（新しいタブ）</a>` : '';
    });
    // 下へ下ろす線の本数だけ、画像の下に溝を取る
    el.querySelectorAll('.shot__frame').forEach(fr => {
      const n = [...fr.querySelectorAll('.mk[data-to]')].reduce((a, mk) => a + mk.dataset.to.split(',').filter(sp => sp.split('@')[2] === 'down').length, 0);
      if (n) fr.style.marginBottom = (28 + n * 16) + 'px';
    });
  }

  // ---------- カード ----------
  const ICON = {
    person: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="5" r="3" fill="currentColor"/><path d="M2 15c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5z" fill="currentColor"/></svg>',
    container: '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="1.5" y="3" width="13" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
    component: '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="4" y="2.5" width="10.5" height="11" rx="1.5" fill="none" stroke="currentColor" stroke-width="2"/><rect x="1" y="5" width="5" height="2.5" fill="currentColor"/><rect x="1" y="9" width="5" height="2.5" fill="currentColor"/></svg>',
    store: '<svg viewBox="0 0 16 16" aria-hidden="true"><ellipse cx="8" cy="3.5" rx="6" ry="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M2 3.5v9c0 1.1 2.7 2 6 2s6-.9 6-2v-9" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
    queue: '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="1" y="4" width="14" height="8" rx="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M6 4v8M10 4v8" stroke="currentColor" stroke-width="1.5"/></svg>',
    ext: '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="1.5" y="3" width="13" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="3 2"/></svg>',
  };
  const C4J = { person: '人', container: 'コンテナ', component: 'コンポーネント', store: 'データストア', queue: 'キュー', ext: '外部システム' };
  const kindHtml = k => `<span class="kind is-${k}">${ICON[k]}${C4J[k]}</span>`;
  function tagHtml(c) {
    const kind = c.c4 && C4J[c.c4] ? kindHtml(c.c4) : '';
    if (!kind && !c.tag && !c.badge) return '';
    return `<div class="card__tag ${kind ? 'dads-u-dns-16N-130' : 'dads-u-mono-16N-150'}">${kind}${c.tag ? `<span>${c.tag}</span>` : ''}${c.badge || ''}</div>`;
  }
  function mkCard(c, w, parent) {
    const d = document.createElement('div');
    const click = !!(c.detail && String(c.detail).trim());
    d.className = 'card' + (click ? ' is-click' : '') + (/class="shot/.test(c.sum || '') ? ' is-shot' : '') + (c.c4 ? ` is-c4 is-${c.c4}` : '') + (c.cls ? ' ' + c.cls : '');
    d.dataset.id = c.id;
    d.style.setProperty('--edge', edgeOf(c));
    d.style.width = (c.w || w || C.CARD_W) + 'px';
    const toView = c.view && view && c.view !== view.id && B.views.some(v => v.id === c.view) ? `<p><a class="dads-link" href="#${esc(c.view)}">${c.viewLabel || 'このカードのボードを開く'}</a></p>` : '';
    d.innerHTML = tagHtml(c) + (c.title ? H(3, 20, c.title) : '') + (c.tech ? `<p class="c4-tech dads-u-mono-14N-150">［${c.tech}］</p>` : '')
      + (c.path ? `<p class="card__path dads-u-mono-14N-150">${c.path}</p>` : '') + toView + (c.rec ? REC(c.rec) : '')
      + (c.sum ? `<div class="card__body">${c.sum}</div>` : '') + (click ? '<p class="card__more dads-u-dns-14N-130">押すと詳細</p>' : '');
    if (click) {
      d.tabIndex = 0; d.setAttribute('role', 'button'); d.setAttribute('aria-label', `${strip(c.tag)} ${strip(c.title || c.id)} の詳細を開く`.trim());
      d.addEventListener('click', e => { if (!e.target.closest('a')) openDetail(c); });
      d.addEventListener('keydown', e => { if (e.target === d && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openDetail(c); } });
    }
    const mine = l => l.from === c.id || l.to === c.id;
    d.addEventListener('mouseenter', () => hl(mine));
    d.addEventListener('mouseleave', () => hl(null));
    parent.appendChild(d); hydrate(d);
    d.querySelectorAll('.mk[data-to]').forEach(mk => {
      mk.addEventListener('mouseenter', () => hl(l => l.mk === mk));
      mk.addEventListener('mouseleave', () => hl(mine));
    });
    if (ELS[c.id]) note('error', `カード「${c.id}」が同じボードに 2 回出ている`);
    ELS[c.id] = d;
    return d;
  }
  function mkCompanion(c, w, parent) {
    const k = c.companion;
    if (B.ers[k]) return mkErCard(k, w, parent, c.id);
    const cc = card(k, `カード「${c.id}」の companion`);
    return cc ? mkCard(cc, w, parent) : null;
  }
  function head(parent, x, y, w, title, sub, level = 2) {
    const e = document.createElement('div'); e.className = 'colhead'; e.style.width = w + 'px';
    e.innerHTML = (level === 2 ? H(2, 24, title) : H(3, 20, title)) + (sub ? `<p class="dads-u-dns-16N-130">${sub}</p>` : '');
    parent.appendChild(e); place(e, x, y); return e;
  }

  // ---------- 節（section）。節の中は (0,0) から置き、あとで行ごとに並べる ----------
  const KINDS = {
    // 一文の結論と 2〜3 列の要点。開かなくても全部読めるように、ボードの幅いっぱいに置く
    tldr(sec, el) {
      const d = document.createElement('div'); d.className = 'card is-tldr'; d.dataset.id = sec.id;
      const cols = sec.cols || [];
      d.style.setProperty('--tldr-n', Math.max(1, cols.length));
      d.innerHTML = `<div class="card__tag dads-u-mono-16N-150"><span>${sec.tag || 'TL;DR'}</span></div>${sec.title ? H(2, 24, sec.title) : ''}`
        + (cols.length ? `<div class="tldr__cols">${cols.map(c => `<div>${Array.isArray(c) ? UL(c) : c}</div>`).join('')}</div>` : '') + (sec.body || '');
      el.appendChild(d); place(d, 0, 0); d.style.width = (sec.w || C.TLDR_W) + 'px'; hydrate(d);
      return { w: d.offsetWidth, h: d.offsetHeight, fill: !sec.w, resize: W => { d.style.width = W + 'px'; return d.offsetHeight; } };
    },
    // カードを ncol 列の格子に並べる（行の高さはその行でいちばん高いカード）
    cards(sec, el) {
      const n = Math.max(1, sec.ncol || 1), w = sec.w || C.CARD_W, gx = sec.gapX ?? C.GRID_GAP_X, gy = sec.gapY ?? C.GAP;
      const ids = (sec.cards || []).filter(id => card(id, `節「${sec.id}」`));
      let y = 0, maxW = 0;
      for (let i = 0; i < ids.length; i += n) {
        let x = 0, rowH = 0;
        ids.slice(i, i + n).forEach(id => {
          const d = mkCard(B.cards[id], w, el); place(d, x, y);
          let h = d.offsetHeight;
          if (B.cards[id].companion && sec.companion !== false) { const cd = mkCompanion(B.cards[id], w, el); if (cd) { place(cd, x, y + h + 24); h += 24 + cd.offsetHeight; } }
          x += Math.max(w, d.offsetWidth) + gx; rowH = Math.max(rowH, h);
        });
        maxW = Math.max(maxW, x - gx); y += rowH + gy;
      }
      return { w: maxW, h: Math.max(0, y - gy) };
    },
    // 列に分けて置く。キャプチャの目印から線が出るカード（画面など）の列を軸にして、線の行き先のカードを、線の来る高さに揃えて置く。
    // 次の軸のカードは、前の軸のカードの下端と、前の組の行き先のカードの下端のうち、より下から置く（交差と横並びのずれを防ぐ）
    columns(sec, el) {
      const cols = (sec.cols || []).map(c => ({ ...c, w: c.w || C.CARD_W }));
      const byId = {}; let x = 0;
      cols.forEach((c, i) => { c.x = x; byId[c.id] = c; x += c.w + (i < cols.length - 1 ? (c.gap ?? C.COL_GAP) : 0); });
      let headH = 0;
      // 節に見出しがあれば、列の見出しは 1 段下げる
      cols.forEach(c => { if (c.title) headH = Math.max(headH, head(el, c.x, 0, c.w, c.title, c.sub, sec.title ? 3 : 2).offsetHeight); });
      const top0 = headH ? headH + C.HEAD_GAP : 0;
      const y = {}; cols.forEach(c => { y[c.id] = top0; });
      const list = id => ((sec.cards || {})[id] || []).filter(cid => card(cid, `節「${sec.id}」の列「${id}」`));
      Object.keys(sec.cards || {}).forEach(k => { if (!byId[k]) note('error', `節「${sec.id}」の cards に、cols に無い列「${k}」がある`); });
      const colOf = {}; cols.forEach(c => list(c.id).forEach(cid => { colOf[cid] = c.id; }));
      const compCol = {}; cols.forEach(c => { if (c.companion) compCol[c.companion] = c.id; });
      const isComp = new Set(cols.filter(c => c.companion).map(c => c.id));
      const after = {}; Object.keys(colOf).forEach(cid => { const a = B.cards[cid].after; if (a) (after[a] = after[a] || []).push(cid); });
      const placed = new Set();
      const put = (cid, top) => {
        const col = byId[colOf[cid]], c = B.cards[cid];
        const d = mkCard(c, col.w, el); place(d, col.x, top); placed.add(cid);
        let bottom = top + d.offsetHeight;
        const cc = compCol[col.id];
        if (cc && c.companion) { const cd = mkCompanion(c, byId[cc].w, el); if (cd) { place(cd, byId[cc].x, top); bottom = Math.max(bottom, top + cd.offsetHeight); } }
        y[col.id] = bottom + C.GAP; if (cc) y[cc] = Math.max(y[cc], y[col.id]);
        (after[cid] || []).forEach(a => { if (!placed.has(a) && colOf[a] === col.id) put(a, y[col.id]); });
        return d;
      };
      const targetsOf = cid => [...String(B.cards[cid].sum || '').matchAll(/data-to="([^"]*)"/g)].flatMap(m => m[1].split(',').filter(Boolean).map(sp => sp.split('@')[0]));
      const lead = cols.find(c => !isComp.has(c.id) && list(c.id).some(cid => targetsOf(cid).some(t => colOf[t] && colOf[t] !== c.id)));
      const targetCols = new Set();
      if (lead) list(lead.id).forEach(cid => targetsOf(cid).forEach(t => { if (colOf[t] && colOf[t] !== lead.id) targetCols.add(colOf[t]); }));
      // 線の来ない列は上から積む
      cols.forEach(c => { if (c === lead || targetCols.has(c.id) || isComp.has(c.id)) return; list(c.id).forEach(cid => { if (!placed.has(cid)) put(cid, y[c.id]); }); });
      if (lead) list(lead.id).forEach(cid => {
        if (placed.has(cid)) return;
        const mine = [...new Set(targetsOf(cid))].filter(t => colOf[t] && colOf[t] !== lead.id && !placed.has(t));
        const tcols = [...new Set(mine.map(t => colOf[t]))];
        const top = Math.max(y[lead.id], ...tcols.map(k => y[k]), ...tcols.filter(k => compCol[k]).map(k => y[compCol[k]]));
        const d = put(cid, top);
        const firstY = {};
        d.querySelectorAll('.mk[data-to]').forEach(mk => {
          const b = boxIn(mk, el), f = boxIn(mk.parentElement, el);
          mk.dataset.to.split(',').filter(Boolean).forEach(sp => {
            const [t, at, route] = sp.split('@');
            const wy = route === 'down' ? f.y + f.h + 20 : route ? f.y + f.h * parseFloat(route.slice(2)) / 100 : b.y + b.h * +at;
            firstY[t] = Math.min(firstY[t] ?? Infinity, wy);
          });
        });
        mine.sort((a, b) => firstY[a] - firstY[b]).forEach(t => { if (!placed.has(t)) put(t, Math.max(y[colOf[t]], firstY[t] - 44)); });
      });
      cols.forEach(c => list(c.id).forEach(cid => { if (!placed.has(cid)) put(cid, y[c.id]); }));
      const kids = [...el.children];
      return { w: Math.max(x, ...kids.map(k => k.offsetLeft + k.offsetWidth)), h: Math.max(top0, ...kids.map(k => k.offsetTop + k.offsetHeight)) };
    },
    // 位置を指定して置く（C4 の C1〜C3 など）。items は [id, x, y, 幅]。boundaries でシステムの境界を囲む
    free(sec, el) {
      (sec.items || []).forEach(it => {
        const [id, x, y, w] = Array.isArray(it) ? it : [it.id, it.x, it.y, it.w];
        const c = card(id, `節「${sec.id}」`); if (!c) return;
        place(mkCard(c, w || c.w || (c.c4 ? C.C4_W : C.CARD_W), el), x, y);
      });
      (sec.boundaries || []).forEach(bd => {
        const bs = (bd.ids || []).map(id => ELS[id]).filter(e => e && e.parentElement === el).map(e => ({ x: e.offsetLeft, y: e.offsetTop, w: e.offsetWidth, h: e.offsetHeight }));
        if (!bs.length) { note('warn', `節「${sec.id}」の境界「${strip(bd.label)}」で囲むカードが無い`); return; }
        const pad = bd.pad ?? 40, padB = bd.padBottom ?? 120;  // 下は名札のぶん広く取る
        const bx = Math.min(...bs.map(b => b.x)) - pad, by = Math.min(...bs.map(b => b.y)) - pad;
        const e = document.createElement('div'); e.className = 'boundary'; e.dataset.ids = bd.ids.join(',');
        e.style.width = (Math.max(...bs.map(b => b.x + b.w)) + pad - bx) + 'px'; e.style.height = (Math.max(...bs.map(b => b.y + b.h)) + padB - by) + 'px';
        e.innerHTML = `<p class="boundary__label dads-u-dns-16N-130"><strong>${bd.label}</strong>${bd.sub ? `<span>${bd.sub}</span>` : ''}</p>`;
        el.insertBefore(e, el.firstChild); place(e, bx, by);
      });
      if (sec.legend === 'c4') {
        const kids = [...el.children];
        const lg = c4Legend(el, sec);
        const [lx, ly] = sec.legendAt || [Math.max(0, ...kids.map(k => k.offsetLeft + k.offsetWidth)) + 80, 0];
        place(lg, lx, ly);
      }
      const kids = [...el.children];
      return { w: Math.max(0, ...kids.map(k => k.offsetLeft + k.offsetWidth)), h: Math.max(0, ...kids.map(k => k.offsetTop + k.offsetHeight)) };
    },
    // ER 図 1 枚
    er(sec, el) {
      const d = mkErCard(sec.er, sec.w || 1200, el); if (!d) return { w: 0, h: 0 };
      place(d, 0, 0); return { w: d.offsetWidth, h: d.offsetHeight };
    },
  };
  function c4Legend(parent, sec) {
    const d = document.createElement('div'); d.className = 'card c4-legend'; d.dataset.id = `${sec.id}:c4-legend`;
    d.style.setProperty('--edge', 'var(--color-neutral-solid-gray-536)'); d.style.width = C.C4_W + 'px';
    const kinds = [...new Set([...parent.querySelectorAll('.card.is-c4')].map(e => B.cards[e.dataset.id] && B.cards[e.dataset.id].c4))].filter(k => C4J[k]);
    const line = dash => `<svg width="72" height="16" aria-hidden="true"><line x1="2" y1="8" x2="58" y2="8" stroke="currentColor" stroke-width="2.5"${dash ? ' stroke-dasharray="10 6"' : ''}/><path d="M70 8 L56 2 L56 14 Z" fill="currentColor"/></svg>`;
    const desc = { person: '使う人（上が丸いカード）', container: '中で動くもの。［ ］は技術と実体名', component: 'コンテナの中の部品', store: 'データを置く所', queue: 'キュー・トピック', ext: '外のシステム（灰色・破線のカード）' };
    d.innerHTML = `${H(3, 18, sec.legendTitle || '図の読み方')}<ul class="dads-u-dns-16N-130">${kinds.map(k => `<li>${kindHtml(k)}${desc[k]}</li>`).join('')}<li>${line(false)}同期の呼び出し・読み書き</li><li>${line(true)}キュー・イベントを通る非同期</li>${(sec.legendExtra || []).map(t => `<li>${t}</li>`).join('')}</ul>`;
    parent.appendChild(d); return d;
  }
  function buildSection(sec) {
    const el = document.createElement('div'); el.className = 'sect'; el.dataset.sec = sec.id;
    world.appendChild(el); place(el, 0, 0);
    const kind = sec.kind || 'cards', fn = KINDS[kind];
    if (!fn) { note('error', `節「${sec.id}」の kind「${kind}」は無い（${Object.keys(KINDS).join('・')}）`); return { el, w: 0, h: 0, ox: 0, oy: 0, sec }; }
    const r = fn(sec, el) || { w: 0, h: 0 };
    // 左上へはみ出した子（境界線など）を節の中へ戻す
    const kids = [...el.children];
    let ox = -Math.min(0, ...kids.map(k => k.offsetLeft)), oy = -Math.min(0, ...kids.map(k => k.offsetTop));
    if (ox || oy) kids.forEach(k => place(k, k.offsetLeft + ox, k.offsetTop + oy));
    let w = Math.max(r.w + ox, ...kids.map(k => k.offsetLeft + k.offsetWidth));
    let h = Math.max(r.h + oy, ...kids.map(k => k.offsetTop + k.offsetHeight));
    if (sec.title && kind !== 'tldr') {
      const hd = head(el, 0, 0, Math.max(w, C.CARD_W), sec.title, sec.sub);
      const dy = hd.offsetHeight + C.HEAD_GAP;
      kids.forEach(k => place(k, k.offsetLeft, k.offsetTop + dy));
      oy += dy; h += dy; w = Math.max(w, hd.offsetWidth);
    }
    return { el, w, h, ox, oy, sec, resize: r.resize, fill: r.fill };
  }

  // ---------- ボード 1 枚の配置 ----------
  function layout(v) {
    view = v;
    closeAll();
    [...world.children].forEach(ch => { if (ch !== wires) ch.remove(); });
    [ELS, SECT].forEach(o => Object.keys(o).forEach(k => delete o[k]));
    wires.innerHTML = ''; WIRES.length = 0; RELS.length = 0;
    const built = v.rows.map(r => r.map(buildSection));
    const rowW = built.map(r => r.filter(b => !(b.fill && r.length === 1)).reduce((a, b, i) => a + b.w + (i ? C.SEC_GAP_X : 0), 0));
    const W = Math.max(0, ...rowW) || C.TLDR_W;
    built.forEach(r => { if (r.length === 1 && r[0].fill) { r[0].h = r[0].resize(W); r[0].w = W; } });
    let y = 0;
    built.forEach(r => {
      let x = 0, h = 0;
      r.forEach(b => { place(b.el, x, y); SECT[b.sec.id] = { el: b.el, x, y, w: b.w, h: b.h, ox: b.ox, oy: b.oy, sec: b.sec }; x += b.w + (b.sec.gapRight ?? C.SEC_GAP_X); h = Math.max(h, b.h); });
      y += h + C.SEC_GAP_Y;
    });
    world.dataset.w = Math.max(W, ...Object.values(SECT).map(o => o.x + o.w));
    world.dataset.h = Math.max(0, y - C.SEC_GAP_Y);
    wires.setAttribute('width', +world.dataset.w + 800); wires.setAttribute('height', +world.dataset.h + 800);
    drawMarkWires(); drawRels();
    sectionButtons(); markSide();
    document.title = v === B.views[0] ? BASE_TITLE : `${BASE_TITLE}（${strip(v.label)}）`;
  }

  // ---------- 目印からの線：目印の端 → 載っているカードの端（水平）→ 行き先のカードの端（曲線）。端に「S2-4」のように カード-番号 を書く ----------
  function drawMarkWires() {
    const pairs = [];
    world.querySelectorAll('.card .mk[data-to]').forEach(mk => {
      const src = mk.closest('.card'), from = src.dataset.id, frame = mk.parentElement;
      const b = boxIn(mk, world), f = boxIn(frame, world), sc = boxIn(src, world);
      mk.dataset.to.split(',').filter(Boolean).forEach(spec => {
        const [to, at, route] = spec.split('@');
        if (!B.cards[to]) { note('error', `「${from}」の目印 ${mk.dataset.n} の行き先「${to}」が cards に無い`); return; }
        if (!ELS[to]) { note('warn', `「${from}」の目印 ${mk.dataset.n} の行き先「${to}」がこのボードに無いので、線を引いていない`); return; }
        const t = boxIn(ELS[to], world);
        pairs.push({ from, to, mk, frame, n: mk.dataset.n, side: t.x + t.w / 2 < sc.x + sc.w / 2 ? 'L' : 'R', gray: mk.classList.contains('is-no'), b, f, sc, t, at: +at, route });
      });
    });
    // 下ろす線の溝：右へ出る線は右の目印ほど上の溝、左へ出る線は左の目印ほど上の溝（縦の線どうしが交差しない）
    const lanes = new Map();
    pairs.filter(p => p.route === 'down').forEach(p => { if (!lanes.has(p.frame)) lanes.set(p.frame, []); lanes.get(p.frame).push(p); });
    lanes.forEach(list => {
      list.forEach(p => { p.xs = p.b.x + p.b.w * p.at; p.ys = p.b.y + p.b.h; });
      const R = list.filter(p => p.side === 'R').sort((a, c) => c.xs - a.xs), L = list.filter(p => p.side === 'L').sort((a, c) => a.xs - c.xs);
      [...R, ...L].forEach((p, k) => { p.y = p.f.y + p.f.h + 20 + k * 16; });
    });
    pairs.forEach(p => {
      if (p.route === 'down') return;
      if (p.route) { p.xs = p.b.x + p.b.w * p.at; p.ys = p.route.startsWith('up') ? p.b.y : p.b.y + p.b.h; p.y = p.f.y + p.f.h * parseFloat(p.route.slice(2)) / 100; }
      else { p.xs = p.side === 'R' ? p.b.x + p.b.w : p.b.x; p.ys = p.y = p.b.y + p.b.h * p.at; }
    });
    // 入口：行き先と向きごとに、線の高さの順で上から並べる
    const byTo = {};
    pairs.forEach(p => { (byTo[p.to + '|' + p.side] = byTo[p.to + '|' + p.side] || []).push(p); });
    Object.values(byTo).forEach(ps => {
      ps.sort((a, c) => a.y - c.y);
      const t = ps[0].t, step = ps.length > 1 ? Math.max(8, Math.min(28, (t.h - 72) / (ps.length - 1))) : 0;
      ps.forEach((p, j) => { p.ty = t.y + 44 + j * step; p.tx = p.side === 'R' ? t.x : t.x + t.w; });
    });
    pairs.forEach(p => {
      const ex = p.side === 'R' ? p.sc.x + p.sc.w : p.sc.x, mx = (ex + p.tx) / 2;
      const g = svg('g', { class: 'link' }); g.style.color = p.gray ? 'var(--board-mark-no)' : 'var(--board-mark)';
      g.appendChild(svg('path', { d: `M${p.xs},${p.ys} L${p.xs},${p.y} L${ex},${p.y} C${mx},${p.y} ${mx},${p.ty} ${p.tx},${p.ty}`, class: 'wire' + (p.gray ? ' is-no' : '') }));
      g.appendChild(svg('circle', { cx: p.xs, cy: p.ys, r: 4, class: 'port' }));
      g.appendChild(svg('circle', { cx: p.tx, cy: p.ty, r: 5, class: 'port' }));
      const label = `${B.cards[p.from].wireLabel || p.from}-${p.n}`;
      const lb = svg('text', { x: p.side === 'R' ? p.tx - 12 : p.tx + 12, y: p.ty - 8, 'text-anchor': p.side === 'R' ? 'end' : 'start', class: 'wire-label' });
      lb.textContent = label; g.appendChild(lb); wires.appendChild(g);
      WIRES.push({ kind: 'mark', from: p.from, to: p.to, mk: p.mk, g, label });
    });
  }

  // ---------- カード同士の線（links）：[from, to, 何をするか, 手段, opt] ----------
  // opt：fs・ts（出る辺・入る辺 L/R/T/B。省略時は位置から決める）、fp・tp（辺の上の位置 0〜1。省略時は相手の位置の順に等分）、
  // async（破線）、via（[[x, y], …] 折れ線。x・y は from のカードがある節の中の座標。'sx'・'ex'・'sy'・'ey' は始点・終点の値）、
  // arc（上へ膨らませる高さ）、lt（ラベルの位置 0〜1）、group（線の色）、head: false（矢じりなし）、both（両端に矢じり）
  function anchor(b, side, p) {
    if (side === 'L') return { x: b.x, y: b.y + b.h * p, dx: -1, dy: 0 };
    if (side === 'R') return { x: b.x + b.w, y: b.y + b.h * p, dx: 1, dy: 0 };
    if (side === 'T') return { x: b.x + b.w * p, y: b.y, dx: 0, dy: -1 };
    return { x: b.x + b.w * p, y: b.y + b.h, dx: 0, dy: 1 };
  }
  const bez = (p0, p1, p2, p3, t) => { const u = 1 - t; return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3; };
  const arrow = (x, y, ex, ey) => { const L = Math.hypot(ex, ey) || 1, ux = ex / L, uy = ey / L, hx = x - ux * 14, hy = y - uy * 14; return `M${x},${y} L${hx - uy * 7},${hy + ux * 7} L${hx + uy * 7},${hy - ux * 7} Z`; };
  function drawRels() {
    const list = B.links.map(l => Array.isArray(l) ? { from: l[0], to: l[1], label: l[2] || '', tech: l[3] || '', o: l[4] || {} } : { from: l.from, to: l.to, label: l.label || '', tech: l.tech || '', o: l });
    list.forEach(r => { [r.from, r.to].forEach(id => { if (!B.cards[id]) note('error', `links の「${r.from} → ${r.to}」の「${id}」が cards に無い`); }); });
    const live = list.filter(r => ELS[r.from] && ELS[r.to]);
    live.forEach(r => {
      r.a = boxIn(ELS[r.from], world); r.b = boxIn(ELS[r.to], world);
      const { a, b } = r;
      let s1, s2;
      if (a.x + a.w <= b.x) [s1, s2] = ['R', 'L']; else if (b.x + b.w <= a.x) [s1, s2] = ['L', 'R'];
      else if (a.y + a.h <= b.y) [s1, s2] = ['B', 'T']; else [s1, s2] = ['T', 'B'];
      r.fs = r.o.fs || s1; r.ts = r.o.ts || s2;
    });
    // 位置の指定が無い端は、同じ辺に付く線の数で等分する。相手の位置の順に並べて、辺の近くで線が交差しないようにする
    const ends = {};
    live.forEach(r => {
      if (r.o.fp === undefined) (ends[r.from + r.fs] = ends[r.from + r.fs] || []).push({ r, k: 'fp', side: r.fs, other: r.b });
      if (r.o.tp === undefined) (ends[r.to + r.ts] = ends[r.to + r.ts] || []).push({ r, k: 'tp', side: r.ts, other: r.a });
    });
    Object.values(ends).forEach(es => {
      const key = e => e.side === 'L' || e.side === 'R' ? e.other.y + e.other.h / 2 : e.other.x + e.other.w / 2;
      es.sort((a, c) => key(a) - key(c)).forEach((e, i) => { e.r[e.k] = (i + 1) / (es.length + 1); });
    });
    live.forEach(r => {
      const A = anchor(r.a, r.fs, r.o.fp ?? r.fp), Z = anchor(r.b, r.ts, r.o.tp ?? r.tp);
      let d, lx, ly, ex, ey, sx2, sy2;
      if (r.o.via) {
        const S = SECT[ELS[r.from].closest('.sect').dataset.sec], X0 = S.x + S.ox, Y0 = S.y + S.oy;
        const pts = [A, ...r.o.via.map(([vx, vy]) => ({ x: vx === 'sx' ? A.x : vx === 'ex' ? Z.x : X0 + vx, y: vy === 'sy' ? A.y : vy === 'ey' ? Z.y : Y0 + vy })), Z];
        d = 'M' + pts.map(p => `${p.x},${p.y}`).join(' L');
        let best = -1, bi = 0;
        for (let k = 0; k < pts.length - 1; k++) { const L = Math.hypot(pts[k + 1].x - pts[k].x, pts[k + 1].y - pts[k].y); if (L > best) { best = L; bi = k; } }
        const lt = r.o.lt ?? .5; lx = pts[bi].x + (pts[bi + 1].x - pts[bi].x) * lt; ly = pts[bi].y + (pts[bi + 1].y - pts[bi].y) * lt;
        ex = Z.x - pts[pts.length - 2].x; ey = Z.y - pts[pts.length - 2].y; sx2 = A.x - pts[1].x; sy2 = A.y - pts[1].y;
      } else {
        let c1, c2;
        if (r.o.arc) { const cy = Math.min(A.y, Z.y) - r.o.arc; c1 = { x: A.x, y: cy }; c2 = { x: Z.x, y: cy }; }
        else { const k = Math.max(80, Math.hypot(Z.x - A.x, Z.y - A.y) * .4); c1 = { x: A.x + A.dx * k, y: A.y + A.dy * k }; c2 = { x: Z.x + Z.dx * k, y: Z.y + Z.dy * k }; }
        d = `M${A.x},${A.y} C${c1.x},${c1.y} ${c2.x},${c2.y} ${Z.x},${Z.y}`;
        const lt = r.o.lt ?? .5; lx = bez(A.x, c1.x, c2.x, Z.x, lt); ly = bez(A.y, c1.y, c2.y, Z.y, lt);
        ex = Z.x - c2.x; ey = Z.y - c2.y; sx2 = A.x - c1.x; sy2 = A.y - c1.y;
      }
      const fc = B.cards[r.from], tc = B.cards[r.to];
      const color = r.o.color || (r.o.group ? GC(r.o.group) : (fc.c4 === 'person' || fc.c4 === 'ext') ? edgeOf(tc) : edgeOf(fc));
      const g = svg('g', { class: 'rel' + (r.o.async ? ' is-async' : '') }); g.style.setProperty('--c', color);
      g.appendChild(svg('path', { d, class: 'ln' }));
      if (r.o.head !== false) g.appendChild(svg('path', { class: 'hd', d: arrow(Z.x, Z.y, ex, ey) }));
      if (r.o.both) g.appendChild(svg('path', { class: 'hd', d: arrow(A.x, A.y, sx2, sy2) }));
      if (r.label || r.tech) {
        const t = svg('text', { x: lx, y: ly - 6, 'text-anchor': 'middle' });
        if (r.label) { const t1 = svg('tspan', { class: 't1', x: lx, dy: 0 }); t1.textContent = strip(r.label); t.appendChild(t1); }
        if (r.tech) { const t2 = svg('tspan', { x: lx, dy: r.label ? 22 : 0 }); t2.textContent = `［${strip(r.tech)}］`; t.appendChild(t2); }
        g.appendChild(t);
      }
      wires.appendChild(g);
      RELS.push({ kind: 'rel', from: r.from, to: r.to, g, label: strip(r.label) || `${r.from}→${r.to}` });
    });
  }
  function hl(pred) {
    let any = false;
    [...WIRES, ...RELS].forEach(l => { const hit = !!pred && pred(l); l.g.classList.toggle('is-hl', hit); if (hit) { any = true; wires.appendChild(l.g); } });
    wires.classList.toggle('is-dim', any);
  }

  // ---------- ER 図（IE 記法。箱も線も HTML の要素で描く） ----------
  // - エンティティ：見出しにテーブル名、上段に主キー、区切り線の下にそのほかの属性。右に型。(FK) 外部キー・(UK) 一意キー
  // - リレーションシップ：外部キーの行から参照先のキーの行へ引く。破線は非識別、実線は識別（外部キーが主キーに含まれる）、点線は外部キー制約の無い関係
  // - 線の端の記号：エンティティに近い方が最大（｜＝1、三つ又＝多）、遠い方が最小（○＝0、｜＝1）
  //   参照先の端：外部キーが NULL 可なら「0 か 1」、NOT NULL なら「1 だけ」。外部キー側の端：外部キーが単独で一意なら「0 か 1」、そうでなければ「0 以上」
  // - 配置：layers（段）を左から右へ並べる。layers が無ければ root からたどった距離で段を決め、前の段の位置の平均で並べる。線は段と段の間の溝で上下に折る
  const erDiv = (cls, css) => { const d = document.createElement('div'); d.className = cls; Object.assign(d.style, css); return d; };
  const KEYFLAG = /^(PK|FK|UK\d*)$/;
  function erCols(t) {
    const tags = B.erTags;
    return (t.cols || []).map(c => {
      if (typeof c === 'string') {
        const p = c.split('|'); let flags = p[1] || '', noteT = p[2] || '';
        if (p.length === 2 && flags && !flags.split(/\s+/).every(f => KEYFLAG.test(f) || tags[f])) { noteT = flags; flags = ''; }
        return { name: p[0], type: '', flags: flags.split(/\s+/).filter(Boolean), note: noteT };
      }
      const [name, type = '', flags = '', noteT = ''] = c;
      return { name, type, flags: String(flags).split(/\s+/).filter(Boolean), note: noteT };
    });
  }
  function erDraw(e, key) {
    const wrap = document.createElement('div'); wrap.className = 'erd';
    const ents = new Map((e.ents || []).map(t => [t.name, { ...t, cols: erCols(t) }]));
    const rels = [];
    (e.rels || []).forEach(([c, p, o = {}]) => {
      const [ct, cc] = String(c).split('.'), [pt, pc] = String(p).split('.');
      if (!ents.has(ct) || !ents.has(pt)) { note('error', `ER「${key}」の関係 ${c} → ${p} の表が ents に無い`); return; }
      const t = ents.get(ct), col = t.cols.find(x => x.name === cc);
      if (!col) note('warn', `ER「${key}」：${ct} に列 ${cc} が無い（線の端が見出しに付く）`);
      if (!ents.get(pt).cols.some(x => x.name === pc)) note('warn', `ER「${key}」：${pt} に列 ${pc} が無い（線の端が見出しに付く）`);
      const fl = col ? col.flags : [];
      const nullable = o.null ?? (col ? /\bNULL\b/i.test(col.type) && !/NOT\s+NULL/i.test(col.type) : false);
      const uk = fl.find(f => /^UK\d*$/.test(f));
      const unique = o.uniq ?? ((uk && t.cols.filter(x => x.flags.includes(uk)).length === 1) || (fl.includes('PK') && t.cols.filter(x => x.flags.includes('PK')).length === 1));
      rels.push({ ct, cc, pt, pc, nullable: !!nullable, unique: !!unique, nofk: !!o.nofk, ident: fl.includes('PK') && fl.includes('FK') });
    });
    // 段
    const layer = new Map();
    let cols;
    if (e.layers) {
      cols = e.layers.map(l => l.filter(k => { if (!ents.has(k)) { note('error', `ER「${key}」の layers の「${k}」が ents に無い`); return false; } return true; }));
      cols.forEach((l, i) => l.forEach(k => layer.set(k, i)));
      ents.forEach((_, k) => { if (!layer.has(k)) { note('warn', `ER「${key}」の「${k}」が layers に無いので最後の段に置いた`); cols[cols.length - 1].push(k); layer.set(k, cols.length - 1); } });
    } else {
      const root = e.root && ents.has(e.root) ? e.root : [...ents.keys()][0];
      if (root) { layer.set(root, 0); const q = [root]; while (q.length) { const t = q.shift(); rels.forEach(r => [[r.ct, r.pt], [r.pt, r.ct]].forEach(([a, b]) => { if (a === t && !layer.has(b)) { layer.set(b, layer.get(t) + 1); q.push(b); } })); } }
      ents.forEach((_, k) => { if (!layer.has(k)) layer.set(k, 0); });
      const nL = Math.max(0, ...layer.values()) + 1;
      cols = [...Array(nL)].map(() => []);
      ents.forEach((_, k) => cols[layer.get(k)].push(k));
      for (let L = 1; L < nL; L++) {
        const prev = cols[L - 1];
        const bary = k => { const idx = rels.filter(r => r.ct === k || r.pt === k).map(r => prev.indexOf(r.ct === k ? r.pt : r.ct)).filter(i => i >= 0); return idx.length ? idx.reduce((a, b) => a + b, 0) / idx.length : 1e9; };
        cols[L].sort((a, b) => bary(a) - bary(b));
      }
    }
    rels.forEach(r => { if (Math.abs(layer.get(r.ct) - layer.get(r.pt)) > 1) note('warn', `ER「${key}」：${r.ct}.${r.cc} → ${r.pt} が段を 2 つ以上またぐ（layers を見直す）`); });
    // 箱
    const box = {};
    ents.forEach((t, k) => {
      const b = erDiv('erd-box' + (t.tone ? ` is-${t.tone}` : ''), {});
      const tag = f => B.erTags[f] ? `<span class="er-tag" data-c="${B.erTags[f][1] || 'gray'}">${B.erTags[f][0]}</span>` : '';
      const row = c => `<li data-col="${esc(c.name)}"><code>${c.name}</code>${c.flags.filter(f => f === 'FK' || /^UK\d*$/.test(f)).map(f => `<span class="erd-key">(${f})</span>`).join('')}${c.flags.map(tag).join('')}${c.type ? `<span class="erd-type dads-u-mono-14N-150">${c.type}</span>` : ''}${c.note ? `<span class="erd-note">${c.note}</span>` : ''}</li>`;
      const pk = t.cols.filter(c => c.flags.includes('PK')), rest = t.cols.filter(c => !c.flags.includes('PK'));
      b.innerHTML = `<div class="erd-box__head"><code class="erd-box__name">${k}</code>${t.note ? `<span class="erd-box__note">${t.note}</span>` : ''}</div><ul class="erd-pk">${pk.map(row).join('')}</ul><ul class="erd-attrs">${rest.map(row).join('')}</ul>${t.more ? `<p class="erd-note" style="padding: 0 calc(10 / 16 * 1rem) calc(6 / 16 * 1rem); margin: 0">${t.more}</p>` : ''}`;
      b.dataset.ent = k; wrap.appendChild(b); box[k] = b;
    });
    return { wrap, rels, layer, cols, box };
  }
  // 測ってから位置を決めて線を引く（wrap が文書に入ってから呼ぶ）。図の幅を返す
  function erPlace(g) {
    const { wrap, rels, layer, cols, box } = g;
    if (!cols.length) return 0;
    const rowY = (k, col) => { const li = box[k].querySelector(`li[data-col="${CSS.escape(col)}"]`); return li ? li.offsetTop + li.offsetHeight / 2 + 2 : 24; };
    const gutEdges = cols.map(() => []);
    rels.forEach(r => { gutEdges[Math.min(layer.get(r.ct), layer.get(r.pt))].push(r); });
    const gut = gutEdges.map(es => Math.max(ERC.GUT_MIN, 2 * ERC.STUB + (es.length + 1) * ERC.LANE));
    const colW = cols.map(l => Math.max(200, ...l.map(k => box[k].offsetWidth)));
    const xs = []; let x = 0;
    cols.forEach((_, L) => { xs[L] = x; x += colW[L] + gut[L]; });
    // 縦の位置：前の段のつながる行の高さにそろえる（重ならないように下へずらす）
    const top = {};
    cols.forEach((l, L) => {
      let cursor = 0;
      l.forEach(k => {
        const ys = rels.filter(r => (r.ct === k && layer.get(r.pt) === L - 1) || (r.pt === k && layer.get(r.ct) === L - 1))
          .map(r => { const other = r.ct === k ? r.pt : r.ct, oc = r.ct === k ? r.pc : r.cc, mc = r.ct === k ? r.cc : r.pc; return top[other] + rowY(other, oc) - rowY(k, mc); });
        const want = ys.length ? ys.reduce((a, b) => a + b, 0) / ys.length : cursor;
        top[k] = Math.max(cursor, want);
        box[k].style.left = xs[L] + 'px'; box[k].style.top = top[k] + 'px';
        cursor = top[k] + box[k].offsetHeight + ERC.GAP_Y;
      });
    });
    // 端：同じ行・同じ側に複数の線が付くときは少しずらす
    const ends = rels.map(r => {
      const la = layer.get(r.ct), lb = layer.get(r.pt);
      return { r, c: { k: r.ct, col: r.cc, side: la <= lb ? 'R' : 'L' }, p: { k: r.pt, col: r.pc, side: lb <= la ? 'R' : 'L' } };
    });
    const groups = {};
    ends.forEach(en => [en.c, en.p].forEach(pt => { const k = `${pt.k}|${pt.col}|${pt.side}`; (groups[k] = groups[k] || []).push(pt); }));
    Object.values(groups).forEach(l => l.forEach((pt, i) => { pt.dy = (i - (l.length - 1) / 2) * 7; }));
    ends.forEach(en => [en.c, en.p].forEach(pt => {
      pt.x = xs[layer.get(pt.k)] + (pt.side === 'R' ? box[pt.k].offsetWidth : 0);
      pt.y = top[pt.k] + rowY(pt.k, pt.col) + pt.dy;
      pt.dir = pt.side === 'R' ? 1 : -1;
    }));
    gutEdges.forEach((es, L) => {
      const l = ends.filter(en => es.includes(en.r)).sort((a, b) => Math.min(a.c.y, a.p.y) - Math.min(b.c.y, b.p.y));
      const x0 = xs[L] + colW[L] + ERC.STUB, w = gut[L] - 2 * ERC.STUB;
      l.forEach((en, i) => { en.lane = x0 + w * (i + 1) / (l.length + 1); });
    });
    const tagEl = (el, en) => { el.dataset.a = en.r.ct; el.dataset.b = en.r.pt; wrap.appendChild(el); };
    const line = (x1, y1, x2, y2, en) => {
      const st = en.r.nofk ? 'dotted' : en.r.ident ? 'solid' : 'dashed';
      tagEl(x1 === x2
        ? erDiv('erd-ln', { left: (x1 - 1) + 'px', top: Math.min(y1, y2) + 'px', height: Math.abs(y2 - y1) + 'px', borderLeftStyle: st, borderLeftWidth: '2px' })
        : erDiv('erd-ln', { left: Math.min(x1, x2) + 'px', top: (y1 - 1) + 'px', width: Math.abs(x2 - x1) + 'px', borderTopStyle: st, borderTopWidth: '2px' }), en);
    };
    const mark = (pt, max, min, en) => {
      if (max === 'one') tagEl(erDiv('erd-bar', { left: (pt.x + pt.dir * 10 - 1) + 'px', top: (pt.y - 8) + 'px' }), en);
      else { const ax = pt.x + pt.dir * 18; [-9, 9].forEach(dy => tagEl(erDiv('erd-prong', { left: ax + 'px', top: (pt.y - 1) + 'px', width: Math.hypot(18, dy) + 'px', transform: `rotate(${Math.atan2(dy, -pt.dir * 18) * 180 / Math.PI}deg)` }), en)); }
      if (min === 'one') tagEl(erDiv('erd-bar', { left: (pt.x + pt.dir * 26 - 1) + 'px', top: (pt.y - 8) + 'px' }), en);
      else tagEl(erDiv('erd-ring', { left: (pt.x + pt.dir * 31 - 6) + 'px', top: (pt.y - 6) + 'px' }), en);
    };
    ends.forEach(en => {
      const { c, p } = en;
      line(c.x, c.y, en.lane, c.y, en); line(en.lane, c.y, en.lane, p.y, en); line(en.lane, p.y, p.x, p.y, en);
      mark(c, en.r.unique ? 'one' : 'many', 'zero', en);
      mark(p, 'one', en.r.nullable ? 'zero' : 'one', en);
    });
    const last = cols.length - 1;
    const W = xs[last] + colW[last] + (gutEdges[last].length ? gut[last] : 0);
    const Hh = Math.max(0, ...Object.keys(box).map(k => top[k] + box[k].offsetHeight));
    wrap.style.width = W + 'px'; wrap.style.height = Hh + 'px';
    Object.entries(box).forEach(([k, b]) => {
      b.addEventListener('mouseenter', () => wrap.querySelectorAll(`[data-a="${CSS.escape(k)}"],[data-b="${CSS.escape(k)}"]`).forEach(el => el.classList.add('is-hl')));
      b.addEventListener('mouseleave', () => wrap.querySelectorAll('.is-hl').forEach(el => el.classList.remove('is-hl')));
    });
    return W;
  }
  function erSample(max, min) {
    const x0 = 10, y = 13, st = o => Object.entries(o).map(([k, v]) => `${k}:${v}`).join(';');
    let h = `<span class="erd-sample"><span class="erd-sample__ent"></span><span class="erd-ln" style="${st({ left: x0 + 'px', top: (y - 1) + 'px', width: '70px', 'border-top-style': 'dashed', 'border-top-width': '2px' })}"></span>`;
    if (max === 'one') h += `<span class="erd-bar" style="${st({ left: (x0 + 9) + 'px', top: (y - 8) + 'px' })}"></span>`;
    else [-9, 9].forEach(dy => { h += `<span class="erd-prong" style="${st({ left: (x0 + 18) + 'px', top: (y - 1) + 'px', width: Math.hypot(18, dy) + 'px', transform: `rotate(${Math.atan2(dy, -18) * 180 / Math.PI}deg)` })}"></span>`; });
    if (min === 'one') h += `<span class="erd-bar" style="${st({ left: (x0 + 25) + 'px', top: (y - 8) + 'px' })}"></span>`;
    else h += `<span class="erd-ring" style="${st({ left: (x0 + 25) + 'px', top: (y - 6) + 'px' })}"></span>`;
    return h + '</span>';
  }
  function erLegend(e) {
    const tags = Object.entries(B.erTags).map(([, [label, c]]) => `<span class="er-tag" data-c="${c || 'gray'}">${label}</span>`).join('・');
    return `<div class="erd-legend">
      <p><strong>IE 記法（カラスの足）</strong>で描いている。線の端の記号は、エンティティに近い方が最大（｜＝1、三つ又＝多）、遠い方が最小（○＝0、｜＝1）を表す。</p>
      <ul>
        <li>${erSample('one', 'one')}<span>1 だけ。参照先の側で、外部キーが NOT NULL のとき</span></li>
        <li>${erSample('one', 'zero')}<span>0 か 1。参照先の側で外部キーが NULL 可のとき、または外部キー側で外部キーが単独で一意のとき</span></li>
        <li>${erSample('many', 'zero')}<span>0 以上。外部キー側</span></li>
      </ul>
      <p>線は外部キーの行から参照先のキーの行へ引いた。破線は非識別リレーションシップ（外部キーが主キーに含まれない）、実線は識別リレーションシップ、点線は外部キー制約が無くコードで結合している関係。</p>
      <p>エンティティの上段は主キー。(FK) 外部キー、(UK) 一意キー（UK1 のように番号が同じ列で複合一意）${tags ? `、${tags}` : ''}。${e.legendNote || ''}</p>
    </div>`;
  }
  function mkErCard(k, w, parent, owner) {
    const e = B.ers[k];
    if (!e) { note('error', `ER「${k}」が ers に無い`); return null; }
    const d = document.createElement('div'); d.className = 'card is-er'; d.dataset.id = owner ? `er:${k}@${owner}` : `er:${k}`;
    const oc = owner && B.cards[owner];
    d.style.setProperty('--edge', e.edge || (e.group ? GC(e.group) : oc ? edgeOf(oc) : 'var(--color-neutral-solid-gray-536)'));
    d.style.width = w + 'px';
    const notes = Array.isArray(e.notes) ? (e.notes.length ? H(4, 18, e.notesTitle || '読み方') + UL(e.notes) : '') : (e.notes || '');
    d.innerHTML = `<div class="card__tag dads-u-mono-16N-150"><span>${e.tag || 'ER 図'}</span></div>${e.title ? H(3, 20, e.title) : ''}${e.path ? `<p class="card__path dads-u-mono-14N-150">${e.path}</p>` : ''}${e.legend === false ? '' : erLegend(e)}<div class="erd-host"></div>${notes}`;
    parent.appendChild(d);
    const g = erDraw(e, k); d.querySelector('.erd-host').replaceWith(g.wrap);
    const W = erPlace(g);
    d.style.width = Math.max(w, W + 72) + 'px';  // 図が広いときはカードを広げる（左右の余白 28px と左の帯 8px）
    if (owner) { d.addEventListener('mouseenter', () => hl(l => l.to === owner || l.from === owner)); d.addEventListener('mouseleave', () => hl(null)); }
    ELS[d.dataset.id] = d;
    return d;
  }

  // ---------- 詳細カード（押したカードの右に新しく出す。いくつでも開ける） ----------
  function openDetail(c) {
    if (opened[c.id]) { reveal(opened[c.id]); return; }
    const src = ELS[c.id]; if (!src) return;
    const d = document.createElement('div'); d.className = 'detail';
    d.style.setProperty('--edge', edgeOf(c));
    d.style.width = (c.detailW || (src.offsetWidth >= 900 ? 880 : 720)) + 'px';
    d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', `${strip(c.tag)} ${strip(c.title || c.id)} の詳細`.trim());
    d.innerHTML = `<div class="detail__head"><div>${tagHtml(c)}${c.title ? H(3, 20, c.title) : ''}</div><button class="dads-button" data-type="outline" data-size="xs" type="button">閉じる</button></div>`
      + (c.path ? `<p class="card__path dads-u-mono-14N-150">${c.path}</p>` : '') + (c.rec ? REC(c.rec) : '') + c.detail;
    d.querySelector('.detail__head button').addEventListener('click', e => { e.stopPropagation(); closeDetail(c.id); });
    d.addEventListener('pointerdown', e => e.stopPropagation());
    world.appendChild(d); hydrate(d);
    const sb = boxIn(src, world); place(d, sb.x + sb.w + C.DETAIL_GAP, sb.y);
    opened[c.id] = d; src.classList.add('is-sel');
    if (!AUDIT) reveal(d);
    return d;
  }
  function closeDetail(id) { if (opened[id]) opened[id].remove(); delete opened[id]; if (ELS[id]) ELS[id].classList.remove('is-sel'); }
  function closeAll() { Object.keys(opened).forEach(closeDetail); }

  // ---------- 移動・拡大 ----------
  const barH = () => Math.ceil(bar.getBoundingClientRect().height);
  const syncBar = () => document.documentElement.style.setProperty('--board-bar-h', barH() + 'px');
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  function apply() { world.style.transform = `translate(${tx}px,${ty}px) scale(${s})`; const z = $('zoom-label'); if (z) z.textContent = Math.round(s * 100) + '%'; }
  function zoomAt(f, cx, cy) { const ns = clamp(s * f, .05, 2); tx = cx - (cx - tx) * ns / s; ty = cy - (cy - ty) * ns / s; s = ns; apply(); }
  function fitTo(r) {
    syncBar();
    const vw = Math.max(120, vp.clientWidth - 48), vh = Math.max(120, vp.clientHeight - 48);
    s = clamp(Math.min(1, vw / Math.max(1, r.w), vh / Math.max(1, r.h)), .05, 1);
    tx = (vp.clientWidth - r.w * s) / 2 - r.x * s; ty = 24 - r.y * s; apply();
  }
  const ALL = () => ({ x: 0, y: 0, w: +world.dataset.w, h: +world.dataset.h });
  function reveal(el) {
    const vw = vp.clientWidth, vh = vp.clientHeight;
    const R = (el.offsetLeft + el.offsetWidth) * s + tx, L = el.offsetLeft * s + tx, T0 = el.offsetTop * s + ty;
    if (R > vw - 16) tx -= Math.min(R - vw + 32, L - 16);
    if (T0 < 8 || T0 > vh - 160) ty = 24 - el.offsetTop * s;
    apply();
  }
  function bindControls() {
    const center = () => [vp.clientWidth / 2, vp.clientHeight / 2];
    const on = (id, fn) => { const e = $(id); if (e) e.addEventListener('click', fn); };
    on('zoom-in', () => zoomAt(1.2, ...center()));
    on('zoom-out', () => zoomAt(1 / 1.2, ...center()));
    on('fit', () => { history.replaceState(null, '', '#' + (B.views.length > 1 ? view.id : '')); fitTo(ALL()); });
    on('close-all', closeAll);
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') { closeAll(); return; }
      if (e.target.closest && e.target.closest('input, textarea, .detail')) return;
      if (e.key === '+' || e.key === '=') zoomAt(1.2, ...center());
      else if (e.key === '-') zoomAt(1 / 1.2, ...center());
      else if (e.key === '0') fitTo(ALL());
    });
    // ホイールは移動、Ctrl（Mac は ⌘）＋ホイールとトラックパッドのピンチは拡大縮小。細かく効くように指数で変える
    vp.addEventListener('wheel', e => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) { const r = vp.getBoundingClientRect(); zoomAt(Math.exp(-e.deltaY * .0015), e.clientX - r.left, e.clientY - r.top); }
      else { tx -= e.deltaX; ty -= e.deltaY; apply(); }
    }, { passive: false });
    // 背景でもカードの上でもドラッグで動かせる（動かしたときはクリックにしない）
    vp.addEventListener('pointerdown', e => {
      if (e.button !== 0 || e.target.closest('.detail') || e.target.closest('a')) return;
      e.preventDefault(); window.getSelection()?.removeAllRanges();
      const st = { x: e.clientX, y: e.clientY, tx, ty }; let moved = false;
      const mv = ev => { const dx = ev.clientX - st.x, dy = ev.clientY - st.y; if (!moved && Math.hypot(dx, dy) < 5) return; moved = true; vp.classList.add('is-drag'); tx = st.tx + dx; ty = st.ty + dy; apply(); };
      const up = () => {
        window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); vp.classList.remove('is-drag');
        if (moved) { const kill = ev => ev.stopPropagation(); window.addEventListener('click', kill, { capture: true, once: true }); setTimeout(() => window.removeEventListener('click', kill, true), 50); }
      };
      window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
      // ドラッグの外でクリックしたときは、カードの focus を残す
      if (e.target.closest('.card.is-click')) e.target.closest('.card.is-click').focus({ preventScroll: true });
    });
    vp.addEventListener('dragstart', e => { if (!e.target.closest || !e.target.closest('.detail')) e.preventDefault(); });
    window.addEventListener('resize', syncBar);
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(syncBar).observe(bar);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(syncBar);
    syncBar();
    window.addEventListener('hashchange', route);
  }

  // ---------- バーとサイドバー ----------
  function buildLegend() {
    const ul = $('board-legend'); if (!ul) return;
    const items = Object.values(B.groups).filter(g => g.label).map(g => [g.color, g.label]);
    (B.legend || []).forEach(l => items.push(Array.isArray(l) ? l : [l.color, l.label]));
    if (BOARD_MARKS.some(m => m.marks.length) && B.markLegend !== false) {
      items.push(['var(--board-mark)', B.markLabel || 'キャプチャの目印と、関わるカードへの線']);
      if (BOARD_MARKS.some(m => m.marks.some(k => k.no))) items.push(['var(--board-mark-no)', B.markNoLabel || '変更なしの所（点線）']);
    }
    ul.innerHTML = items.map(([c, l]) => `<li><i style="background: ${c}"></i>${l}</li>`).join('');
  }
  let sideOpen = true;
  function setSideOpen(open, adjustPan = true) {
    const nav = $('board-side'); if (!nav || B.views.length < 2) return;
    const oldLeft = adjustPan ? vp.getBoundingClientRect().left : 0;
    sideOpen = !!open;
    nav.hidden = !sideOpen;
    document.documentElement.style.setProperty('--board-side-w', sideOpen ? 'min(calc(240 / 16 * 1rem), 75vw)' : '0px');
    const btn = $('side-toggle');
    if (btn) {
      btn.setAttribute('aria-expanded', String(sideOpen));
      btn.textContent = sideOpen ? 'サイドバーを隠す' : 'サイドバーを表示';
    }
    syncBar();
    if (adjustPan) {
      const newLeft = vp.getBoundingClientRect().left;
      if (newLeft !== oldLeft) { tx += oldLeft - newLeft; apply(); }
    }
  }
  function buildSide() {
    const nav = $('board-side'); if (!nav) return;
    if (B.views.length < 2) { nav.hidden = true; document.documentElement.style.setProperty('--board-side-w', '0px'); return; }
    nav.innerHTML = `<p class="side__title">${B.sideTitle || 'ボード'}</p><ul class="side__list">${B.views.map(v => `<li><a class="side__link" href="#${esc(v.id)}" data-view="${esc(v.id)}"><span class="side__name">${v.label || v.id}</span>${v.sub ? `<span class="side__sub">${v.sub}</span>` : ''}</a></li>`).join('')}</ul>`;
    const tools = bar.querySelector('.bar__tools');
    if (tools && !$('side-toggle')) {
      const btn = document.createElement('button');
      btn.className = 'dads-button'; btn.dataset.type = 'outline'; btn.dataset.size = 'xs'; btn.type = 'button';
      btn.id = 'side-toggle'; btn.setAttribute('aria-controls', 'board-side');
      btn.addEventListener('click', () => setSideOpen(!sideOpen));
      tools.prepend(btn);
    }
    setSideOpen(AUDIT || window.innerWidth >= 768, false);
  }
  function markSide() { document.querySelectorAll('#board-side [data-view]').forEach(a => { if (a.dataset.view === view.id) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }); }
  function sectionButtons() {
    const box = $('board-sections'); if (!box) return;
    const secs = view.rows.flat().filter(sc => sc.title && sc.kind !== 'tldr');
    box.innerHTML = secs.length >= 2 ? secs.map(sc => `<button class="dads-button" data-type="text" data-size="xs" type="button" data-go="${esc(sc.id)}">${sc.nav || strip(sc.title)}</button>`).join('') : '';
    box.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => { history.replaceState(null, '', '#' + (B.views.length > 1 ? view.id + '/' : '') + b.dataset.go); fitTo(SECT[b.dataset.go]); }));
    const sep = $('board-sections-sep'); if (sep) sep.hidden = !box.innerHTML;
    syncBar();
  }
  // #ボード、#ボード/節、（ボードが 1 枚なら）#節
  function route() {
    const h = decodeURIComponent(location.hash.slice(1));
    let [vid, sid] = h.split('/');
    let v = B.views.find(x => x.id === vid);
    if (!v) { v = B.views.find(x => x.rows.flat().some(sc => sc.id === vid)) || B.views[0]; if (v.rows.flat().some(sc => sc.id === vid)) sid = vid; }
    if (view !== v) layout(v);
    if (sid && SECT[sid]) fitTo(SECT[sid]); else fitTo(ALL());
  }

  // ---------- 監査（?audit を付けて開くと、全部のボードを順に配置して問題を JSON に書き出す。scripts/audit.py が読む） ----------
  function writeReport(out) {
    const el = document.createElement('script'); el.type = 'application/json'; el.id = 'board-audit';
    el.textContent = JSON.stringify(out).replace(/</g, '\\u003c');
    document.body.appendChild(el); document.documentElement.dataset.audit = 'done';
  }
  function samplePath(path) {
    const L = path.getTotalLength(), pts = [];
    for (let d = 0; d <= L; d += 10) { const p = path.getPointAtLength(d); pts.push([p.x, p.y]); }
    const p = path.getPointAtLength(L); pts.push([p.x, p.y]);
    return pts;
  }
  const inter = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 2 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 2;
  function segX(p1, p2, p3, p4) {
    const d = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const d1 = d(p3, p4, p1), d2 = d(p3, p4, p2), d3 = d(p1, p2, p3), d4 = d(p1, p2, p4);
    return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
  }
  function auditView(v, out) {
    const vr = { id: v.id, w: +world.dataset.w, h: +world.dataset.h, cards: 0, wires: WIRES.length, links: RELS.length, sections: v.rows.flat().filter(sc => sc.title && sc.kind !== 'tldr').map(sc => sc.id) };
    const items = [...world.querySelectorAll('.card, .colhead')].filter(e => !e.closest('.detail')).map(e => ({
      e, r: boxIn(e, world), id: e.dataset.id, name: e.classList.contains('colhead') ? `見出し「${strip(e.textContent).slice(0, 24)}」` : `カード「${e.dataset.id}」`,
    }));
    const cards = items.filter(it => it.e.classList.contains('card') && !it.e.closest('.card .card'));
    vr.cards = cards.length;
    // 重なり
    for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
      if (items[i].e.contains(items[j].e) || items[j].e.contains(items[i].e)) continue;
      if (inter(items[i].r, items[j].r)) note('error', `${items[i].name}と${items[j].name}が重なっている`);
    }
    // 境界の線にかかっているカード
    world.querySelectorAll('.boundary').forEach(bd => {
      const br = boxIn(bd, world), ids = new Set(bd.dataset.ids.split(','));
      cards.forEach(it => {
        if (ids.has(it.id)) return;
        const r = it.r, inside = r.x >= br.x && r.y >= br.y && r.x + r.w <= br.x + br.w && r.y + r.h <= br.y + br.h;
        if (inter(r, br) && !inside) note('warn', `${it.name}が境界「${strip(bd.textContent).slice(0, 20)}」の線にかかっている`);
      });
    });
    // ER 図の箱どうしの重なり
    world.querySelectorAll('.erd').forEach(wrap => {
      const bs = [...wrap.querySelectorAll('.erd-box')].map(b => ({ n: b.dataset.ent, r: { x: b.offsetLeft, y: b.offsetTop, w: b.offsetWidth, h: b.offsetHeight } }));
      for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) if (inter(bs[i].r, bs[j].r)) note('error', `ER 図の ${bs[i].n} と ${bs[j].n} が重なっている（${wrap.closest('.card').dataset.id}）`);
    });
    // 線：カードの上を通る・線どうしの交差
    const lines = [...WIRES, ...RELS].map(l => ({ ...l, pts: samplePath(l.g.querySelector('path')) }));
    lines.forEach(l => {
      cards.forEach(it => {
        if (it.id === l.from || it.id === l.to) return;
        const r = it.r;
        if (l.pts.some(([x, y]) => x > r.x + 6 && x < r.x + r.w - 6 && y > r.y + 6 && y < r.y + r.h - 6)) note('warn', `線「${l.label}」（${l.from} → ${l.to}）が${it.name}の上を通る`);
      });
    });
    const CELL = 80, grid = new Map();
    lines.forEach((l, li) => {
      const n = l.pts.length;
      for (let k = 2; k < n - 3; k++) {  // 端の近く（同じ入口・出口の付近）は数えない
        const a = l.pts[k], b = l.pts[k + 1];
        const cx0 = Math.floor(Math.min(a[0], b[0]) / CELL), cx1 = Math.floor(Math.max(a[0], b[0]) / CELL), cy0 = Math.floor(Math.min(a[1], b[1]) / CELL), cy1 = Math.floor(Math.max(a[1], b[1]) / CELL);
        for (let cx = cx0; cx <= cx1; cx++) for (let cy = cy0; cy <= cy1; cy++) { const key = cx + ',' + cy; if (!grid.has(key)) grid.set(key, []); grid.get(key).push([li, a, b]); }
      }
    });
    const crossed = new Set();
    grid.forEach(segs => {
      for (let i = 0; i < segs.length; i++) for (let j = i + 1; j < segs.length; j++) {
        const [la, a1, a2] = segs[i], [lb, b1, b2] = segs[j];
        if (la === lb) continue;
        const A = lines[la], Bl = lines[lb];
        if (A.mk && A.mk === Bl.mk) continue;  // 同じ目印から出る線
        const key = la < lb ? `${la}|${lb}` : `${lb}|${la}`;
        if (!crossed.has(key) && segX(a1, a2, b1, b2)) crossed.add(key);
      }
    });
    crossed.forEach(key => { const [a, b] = key.split('|').map(Number); note('warn', `線「${lines[a].label}」と「${lines[b].label}」が交差している`); });
    vr.crossings = crossed.size;
    // はみ出し（カード・詳細カードの中身が枠を突き破る）
    // 文字だけが箱から溢れることもあるので、要素の矩形ではなく scrollWidth で見る（.doc-scroll と pre は中で横に動かせるので数えない）
    const overflow = (root, name) => {
      const over = root.scrollWidth - root.clientWidth;
      if (over <= 1) return;
      let culprit = null;
      root.querySelectorAll('*').forEach(e => {
        if (e.closest('svg') || (e.parentElement && e.parentElement.closest('.doc-scroll, pre, .erd, .shot__frame'))) return;
        if (e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().right > root.getBoundingClientRect().right) culprit = e;
      });
      const what = culprit ? `${culprit.tagName.toLowerCase()}「${strip(culprit.textContent).slice(0, 30)}」` : '中身';
      note('error', `${name}の中身が枠からはみ出している（${what}、${over}px）。white-space: nowrap や幅の決まった要素を外す。表は T() で包むと横に動かせる`);
    };
    cards.forEach(it => overflow(it.e, it.name));
    Object.values(B.cards).forEach(c => {
      if (!ELS[c.id] || !c.detail) return;
      const d = openDetail(c); if (d) { overflow(d, `カード「${c.id}」の詳細`); closeDetail(c.id); }
    });
    out.views.push(vr);
  }
  function audit() {
    s = 1; tx = 0; ty = 0; apply();
    const out = { errors: [], warnings: [], views: [], shots: BOARD_MARKS, images: {}, fonts: !!(document.fonts && [...document.fonts].some(f => /Noto Sans JP/.test(f.family) && f.status === 'loaded')) };
    B.views.forEach(v => { layout(v); auditView(v, out); });
    view = null;
    Object.entries(SIZES).forEach(([f, sz]) => { out.images[f] = sz; if (!sz) PROBLEMS.errors.push(`画像が読めない：${B.imageDir}/${f}`); });
    BOARD_MARKS.forEach(m => m.marks.forEach(k => {
      if (k.x < 0 || k.y < 0 || k.x + k.w > 100.5 || k.y + k.h > 100.5) PROBLEMS.warnings.push(`${m.file} の目印 ${k.n} が画像の外にはみ出している（x ${k.x}・y ${k.y}・w ${k.w}・h ${k.h}）`);
      else if (k.x < 2 || k.y < 3) PROBLEMS.warnings.push(`${m.file} の目印 ${k.n} が画像の左上の端に近く、番号の丸が欠ける（x ${k.x}・y ${k.y}）`);
    }));
    out.errors = [...PROBLEMS.errors, ...JS_ERRORS]; out.warnings = PROBLEMS.warnings;
    writeReport(out);
    route();
  }

  // ---------- 入口 ----------
  function render(cfg) {
    rendered = true;
    try {
      B = normalize(cfg);
    } catch (err) { JS_ERRORS.push(String(err && err.stack || err)); if (AUDIT) writeReport({ errors: JS_ERRORS, warnings: [], views: [], shots: [] }); throw err; }
    Promise.all([loadFonts(), loadImages()]).then(() => {
      try {
        buildLegend(); buildSide(); bindControls();
        if (AUDIT) audit(); else route();
      } catch (err) {
        JS_ERRORS.push(String(err && err.stack || err)); console.error(err);
        if (AUDIT) writeReport({ errors: [...PROBLEMS.errors, ...JS_ERRORS], warnings: PROBLEMS.warnings, views: [], shots: BOARD_MARKS });
      }
    });
  }
  return { render };
})();
