// Halaman tes waktu reaksi (pekerja dan admin).
import { $, badge, esc, fmtDateTime, pageHead } from './ui.js';
import { getUserResults, saveResult } from './api.js';

let run = null;  // tes yang sedang berjalan
let last = null; // hasil terakhir pekerja

const READY = ['idle', 'Klik untuk mulai', `Tes berisi ${TOTAL_TRIALS} percobaan. ${PRACTICE_TRIALS} pertama adalah latihan.`];
const UNSAVED = ['idle', 'Hasil belum tersimpan', 'Periksa koneksi, lalu klik untuk menyimpan lagi. Tes tidak perlu diulang.'];
const SAVING = ['done', 'Menyimpan hasil...', 'Jangan tutup halaman ini.'];

// Dipanggil saat pindah halaman. Hasil yang belum tersimpan dipertahankan.
export function leaveTest(force = false) {
  if (!run || (!force && ['saving', 'unsaved'].includes(run.phase))) return;
  clearTimeout(run.timer);
  run = null;
}

export async function testPage({ me }) {
  last = (await getUserResults(me.id, 1))[0] || null;
  return {
    title: 'Tes waktu reaksi',
    html: `${pageHead({ title: 'Tes waktu reaksi', sub: 'Klik area di bawah setiap kali warnanya berubah hijau.' })}
      <div class="grid-2">
        <div class="card">
          <div class="arena" id="arena"><p class="arena-msg" id="msg"></p><p class="arena-note" id="note"></p></div>
          <div class="progress"><div id="bar"></div></div>
          <span class="muted small" id="progressText"></span>
        </div>
        <div class="card" id="lastResult"></div>
      </div>`,
    mount(root) {
      $('#arena', root).addEventListener('pointerdown', onArenaClick);
      setArena(...(run?.phase === 'unsaved' ? UNSAVED : run?.phase === 'saving' ? SAVING : READY));
      renderProgress();
      renderLast();
    },
  };
}

function setArena(state, msg, note) {
  const arena = $('#arena');
  if (!arena) return; // sedang di halaman lain
  arena.className = 'arena state-' + state;
  $('#msg').textContent = msg;
  $('#note').textContent = note;
}

function renderProgress() {
  if (!$('#bar')) return;
  const count = run ? run.trials.length : 0;
  $('#bar').style.width = (count / TOTAL_TRIALS) * 100 + '%';
  $('#progressText').textContent = `${count} dari ${TOTAL_TRIALS} percobaan`;
}

function renderLast() {
  const box = $('#lastResult');
  if (!box) return;
  box.innerHTML = last
    ? `<div class="card-head"><h2>Hasil terakhir</h2><a class="link" href="#/skor/${last.id}">Lihat detail</a></div>
      ${badge(last.kategori)}
      <div class="big-score"><strong>${last.avg}</strong><span>ms rata-rata</span></div>
      <p>${esc(CATEGORIES[last.kategori].saran)}</p>
      <p class="muted small">${fmtDateTime(last.created_at)}</p>`
    : '<div class="card-head"><h2>Hasil terakhir</h2></div><p class="muted">Belum ada hasil. Selesaikan tes dulu.</p>';
}

function startWait() {
  const current = run;
  current.phase = 'wait';
  setArena('wait', 'Tunggu warna hijau...', 'Jangan klik dulu.');
  current.timer = setTimeout(() => {
    current.phase = 'go';
    setArena('go', 'Klik!', '');
    current.greenAt = performance.now();
  }, 2000 + Math.random() * 2000);
}

function onArenaClick(e) {
  e.preventDefault();

  if (!run || run.phase === 'done') {
    run = { trials: [], phase: 'idle', timer: null, greenAt: 0 };
    renderProgress();
    startWait();
    return;
  }
  if (run.phase === 'saving') return;
  if (run.phase === 'unsaved') {
    finishRun();
    return;
  }
  if (run.phase === 'idle') {
    startWait();
    return;
  }
  if (run.phase === 'wait') {
    clearTimeout(run.timer);
    run.phase = 'idle';
    setArena('idle', 'Terlalu cepat!', 'Klik untuk mencoba lagi.');
    return;
  }

  // phase 'go': hitung waktu reaksi dari saat warna hijau muncul.
  // Reaksi lambat tetap dicatat, karena justru itu tanda kelelahan.
  const rt = Math.min(Math.round(performance.now() - run.greenAt), MAX_REACTION_MS);
  run.phase = 'idle';
  run.trials.push(rt);
  renderProgress();
  if (run.trials.length >= TOTAL_TRIALS) {
    finishRun();
    return;
  }
  setArena('idle', `${rt} ms`, `Klik untuk lanjut · percobaan ${run.trials.length} dari ${TOTAL_TRIALS}`);
}

async function finishRun() {
  const current = run;
  current.phase = 'saving';
  setArena(...SAVING);
  try {
    const saved = await saveResult(current.trials);
    if (run !== current) return; // sudah logout
    current.phase = 'done';
    last = saved;
    setArena('done', `Selesai · rata-rata ${saved.avg} ms`, `${saved.kategori}. Klik untuk tes ulang.`);
    renderLast();
    playAudio(saved.kategori);
  } catch (e) {
    console.error(e);
    if (run !== current) return;
    current.phase = 'unsaved';
    setArena(...UNSAVED);
  }
}

function playAudio(kategori) {
  const id = CATEGORIES[kategori].audioId;
  const audio = id && document.getElementById(id);
  if (!audio) return;
  audio.currentTime = 0;
  audio.play().catch(() => { /* autoplay bisa diblokir browser */ });
}
