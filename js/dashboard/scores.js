// Halaman skor: daftar (admin: semua pekerja, pekerja: miliknya sendiri) dan detail.
import { $, badge, esc, fmtDateTime, masaKerja, pageHead, person, stateBox, trialsChart } from './ui.js';
import { PAGE_SIZE, getResult, getResultIds, listResults } from './api.js';
import { bindSelection, exportMeta, pickCell, pickHead, selectionBar } from './export.js';

export function scoreTable(rows, { withPerson, withLink = true, selectable = false }) {
  return `<div class="table-wrap"><table class="table">
    <thead><tr>${selectable ? pickHead() : ''}${withPerson ? '<th>Pekerja</th>' : ''}<th>Waktu tes</th><th class="num">Rata-rata</th><th>Kategori</th>${withLink ? '<th></th>' : ''}</tr></thead>
    <tbody>${rows.map((r) => `<tr>
      ${selectable ? pickCell(r) : ''}${withPerson ? `<td>${person(r.profiles, masaKerja(r.profiles.tahun_masuk))}</td>` : ''}
      <td>${fmtDateTime(r.created_at)}</td>
      <td class="num">${r.avg} ms</td>
      <td>${badge(r.kategori)}</td>
      ${withLink ? `<td class="col-actions"><a class="link" href="#/skor/${r.id}">Lihat detail</a></td>` : ''}
    </tr>`).join('')}</tbody></table></div>`;
}

export async function scoresPage({ me, query }) {
  const isAdmin = me.role === 'admin';
  const filter = {
    search: isAdmin ? query.get('cari') || '' : '',
    kategori: CATEGORIES[query.get('kategori')] ? query.get('kategori') : '',
    page: Math.max(1, parseInt(query.get('hal'), 10) || 1),
  };
  let latest = await listResults(filter);

  const listHtml = () => {
    const { rows, count, page } = latest;
    if (!rows.length) {
      return filter.search || filter.kategori
        ? stateBox('ri-search-line', 'Tidak ada skor yang cocok', 'Ubah kata kunci atau kategori.')
        : stateBox('ri-bar-chart-2-line', 'Belum ada skor', isAdmin
          ? 'Skor muncul di sini setelah pekerja menyelesaikan tes.'
          : 'Selesaikan tes pertama Anda untuk melihat skor di sini.');
    }
    const from = (page - 1) * PAGE_SIZE + 1;
    return `${scoreTable(rows, { withPerson: isAdmin, selectable: true })}
      <div class="pager"><span>${from}–${from + rows.length - 1} dari ${count} skor</span>
        <span>
          <button class="icon-btn" data-page="${page - 1}" aria-label="Halaman sebelumnya" ${page <= 1 ? 'disabled' : ''}><i class="ri-arrow-left-s-line"></i></button>
          <button class="icon-btn" data-page="${page + 1}" aria-label="Halaman berikutnya" ${page * PAGE_SIZE >= count ? 'disabled' : ''}><i class="ri-arrow-right-s-line"></i></button>
        </span></div>`;
  };

  const options = Object.keys(CATEGORIES).map((k) => `<option ${k === filter.kategori ? 'selected' : ''}>${esc(k)}</option>`).join('');
  return {
    title: isAdmin ? 'Skor' : 'Riwayat skor',
    html: `${pageHead(isAdmin
      ? { title: 'Skor', sub: 'Semua hasil tes waktu reaksi pekerja.' }
      : { title: 'Riwayat skor', sub: 'Semua hasil tes yang pernah Anda kerjakan.' })}
      <div class="card card-table">
        <div class="filters">
          ${isAdmin ? `<div class="search"><i class="ri-search-line"></i><input type="search" id="search" placeholder="Cari nama pekerja" aria-label="Cari nama pekerja" value="${esc(filter.search)}" /></div>` : ''}
          <select id="kategori" aria-label="Filter kategori"><option value="">Semua kategori</option>${options}</select>
        </div>
        ${selectionBar()}
        <div id="list">${listHtml()}</div>
      </div>`,
    mount(root) {
      const picker = bindSelection(root, {
        allIds: () => getResultIds({ search: filter.search, kategori: filter.kategori }),
        allLabel: () => (latest.count ? `Pilih semua ${latest.count} tes${filter.search || filter.kategori ? ' yang cocok' : ''}` : ''),
        meta: (rows) => exportMeta(rows, 'Hasil Tes Waktu Reaksi'),
      });
      let request = 0;
      let timer;
      const reload = async () => {
        const mine = ++request;
        const params = new URLSearchParams();
        if (filter.search) params.set('cari', filter.search);
        if (filter.kategori) params.set('kategori', filter.kategori);
        if (filter.page > 1) params.set('hal', filter.page);
        const list = $('#list', root);
        history.replaceState(null, '', '#/skor' + (params.size ? '?' + params : ''));
        try {
          const result = await listResults(filter);
          if (mine !== request) return;
          latest = result;
          filter.page = result.page;
          list.innerHTML = listHtml();
          picker.sync();
        } catch (e) {
          console.error(e);
          if (mine === request) list.innerHTML = stateBox('ri-wifi-off-line', 'Gagal memuat skor', 'Periksa koneksi lalu coba lagi.');
        }
      };
      $('#search', root)?.addEventListener('input', (e) => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          if (!root.contains(e.target)) return; // sudah pindah halaman
          filter.search = e.target.value;
          filter.page = 1;
          reload();
        }, 300);
      });
      $('#kategori', root).addEventListener('change', (e) => {
        filter.kategori = e.target.value;
        filter.page = 1;
        reload();
      });
      $('#list', root).addEventListener('click', (e) => {
        const button = e.target.closest('[data-page]');
        if (!button) return;
        filter.page = Number(button.dataset.page);
        reload();
      });
    },
  };
}

export async function scoreDetailPage({ me, id }) {
  const r = await getResult(id);
  const back = ['#/skor', me.role === 'admin' ? 'Skor' : 'Riwayat skor'];
  if (!r) {
    return { title: 'Skor tidak ditemukan', html: pageHead({ title: 'Detail skor', back }) + stateBox('ri-file-unknow-line', 'Skor tidak ditemukan', 'Mungkin sudah dihapus.') };
  }
  const c = CATEGORIES[r.kategori];
  return {
    title: 'Detail skor',
    html: `${pageHead({ title: 'Detail skor', sub: fmtDateTime(r.created_at), back })}
      <div class="grid-2">
        <div class="card">
          <div class="card-head"><h2>Waktu reaksi per percobaan</h2></div>
          ${trialsChart(r)}
        </div>
        <div class="card">
          ${me.role === 'admin' ? `${person(r.profiles, masaKerja(r.profiles.tahun_masuk))}<br />` : ''}
          ${badge(r.kategori)}
          <div class="big-score"><strong>${r.avg}</strong><span>ms, rata-rata ${TOTAL_TRIALS - PRACTICE_TRIALS} percobaan</span></div>
          <div class="advice">
            <h3>Kesimpulan</h3><p>${esc(c.arti)}</p>
            <h3>Saran</h3><p>${esc(c.saran)}</p>
          </div>
        </div>
      </div>`,
  };
}
