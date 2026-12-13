// Unduh hasil tes sebagai Excel (.xlsx) atau PDF. Library dimuat saat tombol diklik.
import { fmtDateTime, lamaKerja, toast } from './ui.js';
import { getResultsByIds } from './api.js';

const LIBS = {
  xlsx: ['https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js'],
  pdf: [
    'https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js',
    'https://cdn.jsdelivr.net/npm/jspdf-autotable@3.8.4/dist/jspdf.plugin.autotable.min.js',
  ],
};

const loaded = new Map();
function loadScript(src) {
  if (!loaded.has(src)) {
    loaded.set(src, new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = () => { loaded.delete(src); s.remove(); reject(new Error('Gagal memuat library unduhan. Periksa koneksi lalu coba lagi.')); };
      document.head.append(s);
    }));
  }
  return loaded.get(src);
}
async function loadLib(kind) {
  for (const src of LIBS[kind]) await loadScript(src); // berurutan: autotable butuh jsPDF
}

const stamp = () => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};
const safeName = (s) => s.trim().replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'hasil';

// ---------- EXCEL ----------
function toExcel(rows, { title, filename }) {
  const trialHeads = Array.from({ length: TOTAL_TRIALS }, (_, i) => `P${i + 1}${i < PRACTICE_TRIALS ? ' (latihan)' : ''}`);
  const head = ['No', 'Nama', 'Tahun masuk', 'Masa kerja', 'Gender', 'Umur', 'Waktu tes', 'Rata-rata (ms)', 'Kategori', ...trialHeads];
  const body = rows.map((r, i) => [
    i + 1, r.profiles.nama, r.profiles.tahun_masuk ?? '', r.profiles.tahun_masuk ? lamaKerja(r.profiles.tahun_masuk) : '', r.profiles.gender, r.profiles.umur,
    new Date(r.created_at), r.avg, r.kategori, ...r.trials,
  ]);
  const ws = XLSX.utils.aoa_to_sheet([[title], [`Diunduh ${fmtDateTime(new Date())} · ${rows.length} tes`], [], head, ...body], { cellDates: true, dateNF: 'dd/mm/yyyy hh:mm' });
  ws['!cols'] = [4, 24, 11, 18, 11, 6, 17, 14, 17, ...trialHeads.map(() => 8)].map((wch) => ({ wch }));
  ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 3, c: 0 }, e: { r: 3 + body.length, c: head.length - 1 } }) };

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Hasil tes');
  XLSX.writeFile(wb, `${filename}.xlsx`);
}

// ---------- PDF ----------
const PDF_COLORS = {
  'Normal': [22, 163, 74], 'Kelelahan Ringan': [202, 138, 4], 'Kelelahan Sedang': [234, 88, 12],
  'Kelelahan Berat': [220, 38, 38], 'Perlu Ulang Tes': [100, 116, 139],
};

function toPdf(rows, { title, filename, worker }) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();

  doc.setFont('helvetica', 'bold').setFontSize(16).text(title, 14, 16);
  doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(100);
  doc.text(`reactiontimetest · Diunduh ${fmtDateTime(new Date())} · ${rows.length} tes`, 14, 22);
  let y = 28;
  if (worker) {
    doc.setTextColor(30).setFontSize(10);
    doc.text(`Nama: ${worker.nama}    Masa kerja: ${worker.tahun_masuk ? `sejak ${worker.tahun_masuk} (${lamaKerja(worker.tahun_masuk)})` : '-'}    Gender: ${worker.gender}    Umur: ${worker.umur} tahun`, 14, y);
    y += 6;
  }

  // Kolom sama dengan Excel; 20 percobaan digabung dalam satu kolom supaya muat di A4.
  const head = ['No', 'Nama', 'Tahun masuk', 'Masa kerja', 'Gender', 'Umur', 'Waktu tes', 'Rata-rata (ms)', 'Kategori', `Percobaan (ms), ${PRACTICE_TRIALS} pertama latihan`];
  const body = rows.map((r, i) => {
    const p = r.profiles;
    return [i + 1, p.nama, p.tahun_masuk ?? '-', p.tahun_masuk ? lamaKerja(p.tahun_masuk) : '-', p.gender, p.umur,
      fmtDateTime(r.created_at), r.avg, r.kategori, r.trials.join(', ')];
  });
  const katCol = 8;

  doc.autoTable({
    head: [head], body, startY: y,
    styles: { fontSize: 8, cellPadding: 1.5 },
    headStyles: { fillColor: [59, 130, 246] },
    alternateRowStyles: { fillColor: [245, 247, 250] },
    columnStyles: { 0: { cellWidth: 8, halign: 'right' }, 5: { halign: 'right' }, 7: { halign: 'right' }, 9: { cellWidth: 70, fontSize: 7 } },
    didParseCell: (d) => {
      if (d.section === 'body' && d.column.index === katCol) {
        d.cell.styles.textColor = PDF_COLORS[d.cell.raw] || 30;
        d.cell.styles.fontStyle = 'bold';
      }
    },
    didDrawPage: () => {
      const n = doc.internal.getNumberOfPages();
      doc.setFontSize(8).setTextColor(150).text(`Halaman ${n}`, W - 14, doc.internal.pageSize.getHeight() - 8, { align: 'right' });
    },
  });
  doc.save(`${filename}.pdf`);
}

// ---------- PILIH & UNDUH ----------
// Bar di atas tabel: jumlah tes dipilih, pilih semua, batal pilih, dan tombol unduh.
// Tombol unduh baru muncul setelah ada tes yang dicentang.
export const selectionBar = () => `<div class="select-bar" id="selectBar">
    <span class="muted" id="pickHint"><i class="ri-checkbox-multiple-line"></i> Centang tes yang ingin diunduh.</span>
    <span id="pickInfo" hidden><b id="pickCount"></b> tes dipilih</span>
    <button type="button" class="link" id="pickAll"></button>
    <button type="button" class="link" id="pickNone" hidden>Batal pilih</button>
    <span class="actions" id="pickActions" hidden>
      <button class="btn btn-ghost" data-export="xlsx"><i class="ri-file-excel-2-line"></i> Unduh Excel</button>
      <button class="btn btn-ghost" data-export="pdf"><i class="ri-file-pdf-line"></i> Unduh PDF</button>
    </span>
  </div>`;

// Kolom centang untuk scoreTable.
export const pickHead = () => '<th class="col-pick"><input type="checkbox" data-pick-page aria-label="Pilih semua tes di halaman ini" /></th>';
export const pickCell = (r) => `<td class="col-pick"><input type="checkbox" data-pick="${r.id}" aria-label="Pilih tes ${fmtDateTime(r.created_at)}" /></td>`;

// Pilihan tetap tersimpan saat pindah halaman atau ganti filter, jadi bisa memilih
// beberapa nama lewat pencarian lalu mengunduh semuanya sekaligus.
// allIds: async () => id semua tes yang cocok. allLabel: () => teks tombol "pilih semua".
export function bindSelection(page, { allIds, allLabel, meta }) {
  // #page dipakai ulang antarhalaman, jadi listener dipasang di kartu tabel, bukan di #page.
  const root = page.querySelector('#selectBar').closest('.card');
  const selected = new Set();
  const pageBoxes = () => [...root.querySelectorAll('[data-pick]')];

  const sync = () => {
    const boxes = pageBoxes();
    boxes.forEach((b) => { b.checked = selected.has(b.dataset.pick); });
    const head = root.querySelector('[data-pick-page]');
    if (head) {
      const n = boxes.filter((b) => b.checked).length;
      head.checked = boxes.length > 0 && n === boxes.length;
      head.indeterminate = n > 0 && n < boxes.length;
    }
    const any = selected.size > 0;
    root.querySelector('#pickHint').hidden = any;
    root.querySelector('#pickInfo').hidden = !any;
    root.querySelector('#pickNone').hidden = !any;
    root.querySelector('#pickActions').hidden = !any;
    root.querySelector('#pickCount').textContent = selected.size;
    const label = allLabel();
    const all = root.querySelector('#pickAll');
    all.hidden = !label;
    all.textContent = label || '';
  };

  root.addEventListener('change', (e) => {
    const box = e.target.closest('[data-pick], [data-pick-page]');
    if (!box) return;
    const ids = 'pickPage' in box.dataset ? pageBoxes().map((b) => b.dataset.pick) : [box.dataset.pick];
    ids.forEach((id) => (box.checked ? selected.add(id) : selected.delete(id)));
    sync();
  });
  root.querySelector('#pickNone').addEventListener('click', () => { selected.clear(); sync(); });
  root.querySelector('#pickAll').addEventListener('click', async (e) => {
    const button = e.currentTarget;
    button.disabled = true;
    try {
      (await allIds()).forEach((id) => selected.add(id));
      sync();
    } catch (err) {
      console.error(err);
      toast('Gagal memilih semua tes. Coba lagi.');
    } finally {
      button.disabled = false;
    }
  });

  bindDownload(root, () => getResultsByIds([...selected]), meta);
  sync();
  return { sync };
}

// Judul file: kalau semua tes milik satu pekerja, PDF ikut menampilkan data dirinya.
export function exportMeta(rows, fallbackTitle) {
  const one = rows.every((r) => r.profiles.id === rows[0].profiles.id) ? rows[0].profiles : null;
  return one
    ? { title: `Riwayat Tes ${one.nama}`, name: `riwayat-tes-${one.nama}`, worker: one }
    : { title: fallbackTitle, name: 'hasil-tes' };
}

// getRows: async () => baris hasil (lihat getResultsByIds). meta: (rows) => { title, name, worker? }.
function bindDownload(root, getRows, meta) {
  root.querySelectorAll('[data-export]').forEach((button) => {
    button.addEventListener('click', async () => {
      const kind = button.dataset.export;
      const all = root.querySelectorAll('[data-export]');
      all.forEach((b) => { b.disabled = true; });
      const label = button.innerHTML;
      button.innerHTML = '<i class="ri-loader-4-line"></i> Menyiapkan...';
      try {
        const [rows] = await Promise.all([getRows(), loadLib(kind)]);
        if (!rows.length) { toast('Tidak ada hasil tes untuk diunduh.'); return; }
        const m = meta(rows);
        const opts = { ...m, filename: `${safeName(m.name)}-${stamp()}` };
        (kind === 'xlsx' ? toExcel : toPdf)(rows, opts);
        toast(`${rows.length} hasil tes diunduh.`);
      } catch (e) {
        console.error(e);
        toast(e.message || 'Gagal mengunduh. Coba lagi.');
      } finally {
        if (root.contains(button)) {
          button.innerHTML = label;
          all.forEach((b) => { b.disabled = false; });
        }
      }
    });
  });
}
