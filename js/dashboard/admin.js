// Halaman khusus admin: ringkasan dan kelola pengguna.
import { $, badge, confirmDelete, esc, fmtDateTime, fmtDay, initials, lineChart, masaKerja, mean, pageHead, person, roleName, showError, stateBox, toast } from './ui.js';
import { createUser, deleteUser, getProfile, getResultIds, getScoresSince, getUserResults, getUsers, getWorkersWithLatest, listResults, updateUser } from './api.js';
import { bindSelection, exportMeta, selectionBar } from './export.js';
import { scoreTable } from './scores.js';

const TREND_DAYS = 14;
const HISTORY = 20;
const NEEDS_ATTENTION = ['Kelelahan Sedang', 'Kelelahan Berat'];

// ---------- RINGKASAN ----------
export async function overviewPage() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Array.from({ length: TREND_DAYS }, (_, i) => {
    const d = new Date(today);
    d.setDate(d.getDate() - (TREND_DAYS - 1 - i));
    return d;
  });
  const [workers, scores, recent] = await Promise.all([
    getWorkersWithLatest(), getScoresSince(days[0]), listResults({ size: 5 }),
  ]);

  const byDay = new Map(days.map((d) => [d.toDateString(), []]));
  scores.forEach((s) => byDay.get(new Date(s.created_at).toDateString())?.push(s.avg));
  const trend = days.map((d) => {
    const list = byDay.get(d.toDateString());
    return { label: fmtDay(d), tip: `${fmtDay(d)} · ${list.length} tes`, value: list.length ? Math.round(mean(list)) : null };
  });

  const tested = workers.filter((w) => w.results.length);
  const attention = tested.filter((w) => NEEDS_ATTENTION.includes(w.results[0].kategori))
    .sort((a, b) => b.results[0].avg - a.results[0].avg);
  const stats = [
    ['Total pekerja', workers.length, 'ri-team-line', `${tested.length} sudah pernah tes`],
    ['Tes hari ini', byDay.get(today.toDateString()).length, 'ri-calendar-check-line', `${scores.length} dalam ${TREND_DAYS} hari`],
    ['Rata-rata tim', tested.length ? `${Math.round(mean(tested.map((w) => w.results[0].avg)))} ms` : '-', 'ri-timer-line', 'Dari tes terakhir tiap pekerja'],
    ['Perlu perhatian', attention.length, 'ri-alarm-warning-line', 'Kelelahan sedang atau berat'],
  ];

  const dist = Object.keys(CATEGORIES).map((k) => [k, CATEGORIES[k].cls, tested.filter((w) => w.results[0].kategori === k).length]);
  dist.push(['Belum tes', '', workers.length - tested.length]);

  return {
    title: 'Ringkasan',
    html: `${pageHead({
      title: 'Ringkasan',
      sub: 'Kondisi kelelahan tim berdasarkan tes waktu reaksi.',
      actions: '<a class="btn btn-primary" href="#/pengguna/baru"><i class="ri-user-add-line"></i> Tambah pengguna</a>',
    })}
      <div class="stats">${stats.map(([label, value, icon, note]) => `<div class="card stat">
        <div><span>${label}</span><i class="${icon}"></i></div><strong>${value}</strong><small>${note}</small></div>`).join('')}</div>

      <div class="grid-2 stretch">
        <div class="card">
          <div class="card-head"><div><h2>Rata-rata waktu reaksi harian</h2><p>${TREND_DAYS} hari terakhir, dalam ms. Makin tinggi makin lambat.</p></div></div>
          ${scores.length
    ? `<div class="line-chart" id="trend" role="img" aria-label="${esc('Rata-rata harian: ' + trend.filter((t) => t.value != null).map((t) => `${t.label} ${t.value} ms`).join(', '))}"></div>`
    : stateBox('ri-line-chart-line', 'Belum ada tes', `Tidak ada tes dalam ${TREND_DAYS} hari terakhir.`)}
        </div>
        <div class="card">
          <div class="card-head"><div><h2>Kondisi pekerja</h2><p>Berdasarkan tes terakhir.</p></div></div>
          <ul class="dist">${dist.map(([label, cls, n]) => `<li><div><span>${label}</span><b>${n}</b></div>
            <span class="track"><span class="fill ${cls}" style="width:${workers.length ? (n / workers.length) * 100 : 0}%"></span></span></li>`).join('')}</ul>
        </div>
      </div>

      <div class="grid-2">
        <div class="card card-table">
          <div class="card-head"><h2>Tes terbaru</h2><a class="link" href="#/skor">Lihat semua</a></div>
          ${recent.rows.length ? scoreTable(recent.rows, { withPerson: true, withLink: false }) : stateBox('ri-bar-chart-2-line', 'Belum ada skor', 'Skor muncul setelah pekerja menyelesaikan tes.')}
        </div>
        <div class="card">
          <div class="card-head"><h2>Perlu perhatian</h2></div>
          ${attention.length
    ? `<ul class="people">${attention.slice(0, 5).map((w) => `<li>${person(w, `${w.results[0].avg} ms · ${fmtDay(w.results[0].created_at)}`)}${badge(w.results[0].kategori)}</li>`).join('')}</ul>
              ${attention.length > 5 ? `<p class="muted small">dan ${attention.length - 5} pekerja lain</p>` : ''}`
    : stateBox('ri-shield-check-line', 'Tidak ada', 'Belum ada pekerja dengan kelelahan sedang atau berat.')}
        </div>
      </div>`,
    mount(root) {
      const el = $('#trend', root);
      if (el) lineChart(el, trend);
    },
  };
}

// ---------- PENGGUNA: DAFTAR ----------
function askDelete(user, onDone) {
  confirmDelete({
    title: `Hapus ${user.nama}?`,
    text: 'Akun dan semua skor miliknya akan dihapus permanen. Tindakan ini tidak bisa dibatalkan.',
    async onOk() {
      await deleteUser(user.id);
      toast(`Akun ${user.nama} dihapus.`);
      onDone();
    },
  });
}

export async function usersPage({ me, refresh }) {
  const users = await getUsers();
  const filter = { search: '', role: '' };

  const listHtml = () => {
    const q = filter.search.trim().toLowerCase();
    const rows = users.filter((u) => (!filter.role || u.role === filter.role)
      && (!q || [u.nama, u.username, String(u.tahun_masuk ?? '')].some((v) => v.toLowerCase().includes(q))));
    if (!rows.length) return stateBox('ri-search-line', 'Tidak ada pengguna yang cocok', 'Ubah kata kunci atau peran.');
    return `<div class="table-wrap"><table class="table">
      <thead><tr><th>Nama</th><th>Masa kerja</th><th>Gender</th><th class="num">Umur</th><th>Peran</th><th></th></tr></thead>
      <tbody>${rows.map((u) => `<tr>
        <td>${person(u, '@' + u.username)}</td>
        <td>${esc(masaKerja(u.tahun_masuk))}</td>
        <td>${esc(u.gender)}</td>
        <td class="num">${u.umur}</td>
        <td><span class="role-tag ${u.role}">${roleName(u.role)}</span></td>
        <td class="col-actions">
          <a class="icon-btn" href="#/pengguna/${u.id}/edit" title="Edit" aria-label="Edit ${esc(u.nama)}"><i class="ri-pencil-line"></i></a>
          ${u.id === me.id ? '' : `<button class="icon-btn danger" data-delete="${u.id}" title="Hapus" aria-label="Hapus ${esc(u.nama)}"><i class="ri-delete-bin-line"></i></button>`}
        </td></tr>`).join('')}</tbody></table></div>
      <div class="pager"><span>${rows.length} pengguna</span></div>`;
  };

  return {
    title: 'Pengguna',
    html: `${pageHead({
      title: 'Pengguna',
      sub: 'Kelola akun pekerja dan admin.',
      actions: '<a class="btn btn-primary" href="#/pengguna/baru"><i class="ri-user-add-line"></i> Tambah pengguna</a>',
    })}
      <div class="card card-table">
        <div class="filters">
          <div class="search"><i class="ri-search-line"></i><input type="search" id="search" placeholder="Cari nama, username, atau tahun masuk" aria-label="Cari pengguna" /></div>
          <select id="role" aria-label="Filter peran"><option value="">Semua peran</option><option value="pekerja">Pekerja</option><option value="admin">Admin</option></select>
        </div>
        <div id="list">${listHtml()}</div>
      </div>`,
    mount(root) {
      const list = $('#list', root);
      $('#search', root).addEventListener('input', (e) => { filter.search = e.target.value; list.innerHTML = listHtml(); });
      $('#role', root).addEventListener('change', (e) => { filter.role = e.target.value; list.innerHTML = listHtml(); });
      list.addEventListener('click', (e) => {
        const button = e.target.closest('[data-delete]');
        if (button) askDelete(users.find((u) => u.id === button.dataset.delete), refresh);
      });
    },
  };
}

// ---------- PENGGUNA: DETAIL ----------
const notFound = () => ({
  title: 'Pengguna tidak ditemukan',
  html: pageHead({ title: 'Pengguna', back: ['#/pengguna', 'Pengguna'] }) + stateBox('ri-user-unfollow-line', 'Pengguna tidak ditemukan', 'Mungkin sudah dihapus.'),
});

export async function userDetailPage({ me, id, go }) {
  const [u, results] = await Promise.all([getProfile(id), getUserResults(id, HISTORY)]);
  if (!u) return notFound();
  const bio = [
    ['Username', u.username], ['Masa kerja', masaKerja(u.tahun_masuk)], ['Gender', u.gender],
    ['Umur', `${u.umur} tahun`], ['Terdaftar', fmtDateTime(u.created_at)],
  ];
  return {
    title: u.nama,
    html: `${pageHead({
      title: u.nama,
      back: ['#/pengguna', 'Pengguna'],
      actions: `${u.id === me.id ? '' : '<button class="btn btn-danger-ghost" id="deleteBtn"><i class="ri-delete-bin-line"></i> Hapus</button>'}
        <a class="btn btn-primary" href="#/pengguna/${u.id}/edit"><i class="ri-pencil-line"></i> Edit</a>`,
    })}
      <div class="grid-2">
        <div class="stack">
          ${!results.length ? `<div class="card">${stateBox('ri-bar-chart-2-line', 'Belum ada skor', 'Pengguna ini belum pernah menyelesaikan tes.')}</div>`
      : `<div class="card">
            <div class="card-head"><div><h2>Perkembangan waktu reaksi</h2><p>${results.length} tes terakhir, dalam ms. Makin tinggi makin lambat.</p></div></div>
            <div class="line-chart" id="progress" role="img" aria-label="Grafik waktu reaksi, angkanya ada di tabel riwayat tes"></div>
          </div>
          <div class="card card-table">
            <div class="card-head"><h2>Riwayat tes</h2></div>
            ${selectionBar()}
            ${scoreTable(results, { withPerson: false, selectable: true })}
          </div>`}
        </div>
        <div class="card">
          <span class="avatar large" aria-hidden="true">${esc(initials(u.nama))}</span>
          <dl class="bio">
            <div><dt>Peran</dt><dd><span class="role-tag ${u.role}">${roleName(u.role)}</span></dd></div>
            ${bio.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}
            ${results.length ? `<div><dt>Kondisi terakhir</dt><dd>${badge(results[0].kategori)}</dd></div>` : ''}
          </dl>
        </div>
      </div>`,
    mount(root) {
      $('#deleteBtn', root)?.addEventListener('click', () => askDelete(u, () => go('/pengguna')));
      if (results.length) {
        bindSelection(root, {
          allIds: () => getResultIds({ workerId: u.id }),
          allLabel: () => 'Pilih semua tes pekerja ini',
          meta: (rows) => exportMeta(rows, `Riwayat Tes ${u.nama}`),
        });
      }
      const el = $('#progress', root);
      if (el) lineChart(el, [...results].reverse().map((r) => ({ label: fmtDay(r.created_at), tip: fmtDateTime(r.created_at), value: r.avg })));
    },
  };
}

// ---------- PENGGUNA: TAMBAH & EDIT ----------
export async function userFormPage({ me, id, go, setMe }) {
  const u = id ? await getProfile(id) : null;
  if (id && !u) return notFound();
  const isSelf = u?.id === me.id;
  const value = (key) => (u ? `value="${esc(u[key] ?? '')}"` : '');
  const option = (key, v, label = v) => `<option value="${v}" ${u?.[key] === v ? 'selected' : ''}>${label}</option>`;
  const backTo = u ? `/pengguna/${u.id}` : '/pengguna';

  return {
    title: u ? `Edit ${u.nama}` : 'Tambah pengguna',
    html: `${pageHead({
      title: u ? 'Edit pengguna' : 'Tambah pengguna',
      sub: u ? esc(u.nama) : 'Buat akun baru untuk pekerja atau admin.',
      back: ['#' + backTo, u ? esc(u.nama) : 'Pengguna'],
    })}
      <form class="card form-card" id="userForm">
        <div class="form-section">
          <h2>Profil</h2>
          <label class="field"><span>Nama</span><input name="nama" maxlength="100" autocomplete="off" required ${value('nama')} /></label>
          <div class="field-row">
            <label class="field"><span>Gender</span><select name="gender" required><option value="">Pilih gender</option>${option('gender', 'Laki-laki')}${option('gender', 'Perempuan')}</select></label>
            <label class="field"><span>Umur</span><input name="umur" type="number" min="15" max="100" required ${value('umur')} /></label>
            <label class="field"><span>Tahun masuk kerja</span><input name="tahun_masuk" type="number" min="1950" max="${new Date().getFullYear()}" placeholder="mis. 2018" required ${value('tahun_masuk')} />
              <small>Masa kerja dihitung otomatis sampai tahun ini.</small></label>
            <label class="field"><span>Peran</span><select name="role" ${isSelf ? 'disabled' : ''}>${option('role', 'pekerja', 'Pekerja')}${option('role', 'admin', 'Admin')}</select>
              ${isSelf ? '<small>Peran akun sendiri tidak bisa diubah.</small>' : ''}</label>
          </div>
        </div>
        <h2 class="form-title">Akun login</h2>
        <div class="field-row">
          <label class="field"><span>Username</span><input name="username" minlength="3" maxlength="30" pattern="[A-Za-z0-9._\\-]+" title="Huruf, angka, titik, strip, atau garis bawah" autocomplete="off" autocapitalize="none" spellcheck="false" required ${value('username')} ${u ? 'disabled' : ''} />
            <small>${u ? 'Username tidak bisa diubah.' : 'Dipakai untuk login. Tanpa spasi.'}</small></label>
          <label class="field"><span>${u ? 'Password baru' : 'Password'}</span><input name="password" type="password" minlength="8" maxlength="72" autocomplete="new-password" ${u ? '' : 'required'} />
            <small>${u ? 'Kosongkan jika tidak ingin mengganti.' : 'Minimal 8 karakter.'}</small></label>
        </div>
        <p class="form-error" id="formError" role="alert" hidden></p>
        <div class="actions actions-end">
          <a class="btn btn-ghost" href="#${backTo}">Batal</a>
          <button class="btn btn-primary">${u ? 'Simpan perubahan' : 'Buat akun'}</button>
        </div>
      </form>`,
    mount(root) {
      $('#userForm', root).addEventListener('submit', async (e) => {
        e.preventDefault();
        const form = e.target;
        const button = $('button', form);
        const input = Object.fromEntries(new FormData(form));
        if (isSelf) input.role = u.role; // field yang disabled tidak ikut FormData
        button.disabled = true;
        showError($('#formError', root), '');
        try {
          const saved = u ? await updateUser(u.id, input) : await createUser(input);
          if (isSelf) setMe(await getProfile(me.id));
          toast(u ? 'Perubahan disimpan.' : `Akun ${input.nama.trim()} dibuat.`);
          if (root.contains(form)) go(`/pengguna/${saved.id}`);
        } catch (err) {
          showError($('#formError', form), err.message);
          button.disabled = false;
        }
      });
    },
  };
}
