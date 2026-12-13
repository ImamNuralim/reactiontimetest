// Helper tampilan yang dipakai semua halaman.

export const $ = (s, root = document) => root.querySelector(s);

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

export const mean = (arr) => arr.reduce((a, b) => a + b, 0) / arr.length;
export const fmtDateTime = (iso) => new Date(iso).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
export const fmtDay = (d) => new Date(d).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
export const roleName = (role) => (role === 'admin' ? 'Admin' : 'Pekerja');
// Masa kerja dari tahun masuk, mis. "2018 · 8 tahun"
export const lamaKerja = (tahun) => {
  const n = new Date().getFullYear() - tahun;
  return n < 1 ? 'kurang dari 1 tahun' : `${n} tahun`;
};
export const masaKerja = (tahun) => (tahun ? `${tahun} · ${lamaKerja(tahun)}` : 'Masa kerja belum diisi');
export const initials = (nama) => nama.trim().split(/\s+/).slice(0, 2).map((w) => w[0].toUpperCase()).join('');

export const badge = (kategori) => `<span class="badge ${CATEGORIES[kategori].cls}">${esc(kategori)}</span>`;

export function person({ id, nama }, sub) {
  return `<a class="person" href="#/pengguna/${id}">
    <span class="avatar" aria-hidden="true">${esc(initials(nama))}</span>
    <span><strong>${esc(nama)}</strong><span>${esc(sub)}</span></span>
  </a>`;
}

export function pageHead({ title, sub = '', back, actions = '' }) {
  return `${back ? `<a class="back" href="${back[0]}"><i class="ri-arrow-left-s-line"></i> ${back[1]}</a>` : ''}
    <div class="page-head">
      <div><h1>${esc(title)}</h1>${sub ? `<p>${sub}</p>` : ''}</div>
      ${actions ? `<div class="actions">${actions}</div>` : ''}
    </div>`;
}

export function stateBox(icon, title, text = '', action = '') {
  return `<div class="state"><i class="${icon}"></i><strong>${title}</strong>${text ? `<span>${text}</span>` : ''}${action}</div>`;
}

export function showError(el, text) {
  el.textContent = text || '';
  el.hidden = !text;
}

let toastTimer;
export function toast(text) {
  const el = $('#toast');
  el.textContent = text;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 4000);
}

// Dialog konfirmasi hapus. onOk melempar Error bila gagal; pesannya tampil di dialog.
export function confirmDelete({ title, text, onOk }) {
  const dialog = $('#confirmDialog');
  const ok = $('#confirmOk');
  $('#confirmTitle').textContent = title;
  $('#confirmText').textContent = text;
  showError($('#confirmError'), '');
  $('#confirmCancel').onclick = () => dialog.close();
  ok.disabled = false;
  ok.onclick = async () => {
    ok.disabled = true;
    try {
      await onOk();
      dialog.close();
    } catch (e) {
      showError($('#confirmError'), e.message);
    } finally {
      ok.disabled = false;
    }
  };
  dialog.showModal();
}

// ---------- GRAFIK ----------
// Grafik garis satu seri. points: [{ label, tip, value }], value null = tidak ada data.
export function lineChart(el, points) {
  const draw = () => {
    const W = el.clientWidth;
    const H = el.clientHeight;
    if (!W) return;
    const m = { top: 12, right: 18, bottom: 26, left: 44 };
    const max = Math.max(400, ...points.map((p) => p.value ?? 0));
    const step = max > 1000 ? 500 : 200;
    const top = Math.ceil(max / step) * step;
    const x = (i) => m.left + (points.length > 1 ? (i / (points.length - 1)) : 0.5) * (W - m.left - m.right);
    const y = (v) => H - m.bottom - (v / top) * (H - m.top - m.bottom);

    let grid = '';
    for (let v = 0; v <= top; v += step) {
      grid += `<line class="grid" x1="${m.left}" x2="${W - m.right}" y1="${y(v)}" y2="${y(v)}"/>
        <text x="${m.left - 8}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
    }
    const every = Math.ceil(points.length / Math.max(2, Math.floor(W / 85)));
    const labels = points.map((p, i) => ((points.length - 1 - i) % every ? ''
      : `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${esc(p.label)}</text>`)).join('');

    // Garis terputus di titik tanpa data, supaya tidak terbaca seolah ada tes.
    let path = '';
    points.forEach((p, i) => {
      if (p.value != null) path += `${i && points[i - 1].value != null ? 'L' : 'M'}${x(i)} ${y(p.value)}`;
    });
    const dots = points.map((p, i) => (p.value == null ? '' : `<circle class="dot" cx="${x(i)}" cy="${y(p.value)}" r="4.5"/>`)).join('');

    el.innerHTML = `<svg aria-hidden="true">${grid}${labels}
      <line class="cross" y1="${m.top}" y2="${H - m.bottom}" visibility="hidden"/>
      <path class="line" d="${path}"/>${dots}</svg><div class="tip" hidden></div>`;

    const tip = $('.tip', el);
    const cross = $('.cross', el);
    const hide = () => { tip.hidden = true; cross.setAttribute('visibility', 'hidden'); };
    el.onpointerleave = hide;
    el.onpointermove = (e) => {
      const px = e.clientX - el.getBoundingClientRect().left;
      let best = -1;
      points.forEach((p, i) => {
        if (p.value != null && (best < 0 || Math.abs(x(i) - px) < Math.abs(x(best) - px))) best = i;
      });
      if (best < 0) return;
      const p = points[best];
      tip.innerHTML = `<strong>${p.value} ms</strong>${esc(p.tip)}`;
      tip.hidden = false;
      const half = tip.offsetWidth / 2;
      tip.style.left = Math.min(Math.max(x(best), half), W - half) + 'px';
      tip.style.top = Math.max(y(p.value), tip.offsetHeight + 12) + 'px';
      cross.setAttribute('x1', x(best));
      cross.setAttribute('x2', x(best));
      cross.setAttribute('visibility', 'visible');
    };
  };
  new ResizeObserver(draw).observe(el);
}

export function trialsChart({ trials, kategori }) {
  const { cls } = CATEGORIES[kategori];
  const max = Math.max(700, ...trials);
  const slots = trials.map((t, i) => {
    const h = (t / max) * 100;
    const practice = i < PRACTICE_TRIALS;
    return `<div class="slot" style="--h:${h}%" data-tip="Percobaan ${i + 1}: ${t} ms${practice ? ' (latihan)' : ''}">
      <div class="bar ${cls} ${practice ? 'practice' : ''}" style="height:${h}%"></div></div>`;
  }).join('');
  return `<div class="trials" role="img" aria-label="Waktu reaksi ${trials.length} percobaan dalam ms: ${trials.join(', ')}">
      <div class="bars">${slots}</div>
      <div class="limit" style="bottom:${(SLOW_LIMIT_MS / max) * 100}%"></div>
    </div>
    <div class="legend">
      <span><i class="sw ${cls} practice"></i> Latihan, tidak dihitung</span>
      <span><i class="sw ${cls}"></i> Dihitung</span>
      <span><i class="sw-line"></i> Batas kelelahan berat, ${SLOW_LIMIT_MS} ms</span>
    </div>`;
}
