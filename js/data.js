// ==== KONSTANTA TES & KATEGORI ==== //
// Rata-rata dan kategori dihitung di database (supabase/schema.sql). Kalau angka
// percobaan atau rentang di sini diubah, ubah juga di sana.

const TOTAL_TRIALS = 20;
const PRACTICE_TRIALS = 5;   // 5 percobaan pertama = latihan, tidak dihitung
const SLOW_LIMIT_MS = 580;   // garis batas di grafik: di atas ini tergolong berat
const MAX_REACTION_MS = 2000; // reaksi lebih lambat dari ini dicatat sebagai 2000 ms

const CATEGORIES = {
  'Normal': {
    cls: 'normal', audioId: 'audio-normal', rentang: '150–240 ms',
    arti: 'Waktu reaksi berada dalam kisaran normal. Tidak ada tanda kelelahan yang berarti.',
    saran: 'Lanjutkan pekerjaan seperti biasa.',
  },
  'Kelelahan Ringan': {
    cls: 'ringan', audioId: 'audio-kelelahan-ringan', rentang: '241–410 ms',
    arti: 'Waktu reaksi mulai melambat. Tanda awal kelelahan mulai muncul.',
    saran: 'Ambil istirahat singkat, minum air, dan pantau kembali di akhir shift.',
  },
  'Kelelahan Sedang': {
    cls: 'sedang', audioId: 'audio-kelelahan-sedang', rentang: '411–580 ms',
    arti: 'Kelelahan sudah cukup terlihat dan dapat memengaruhi fokus.',
    saran: 'Pertimbangkan rotasi tugas atau istirahat lebih panjang. Hindari tugas berisiko tinggi.',
  },
  'Kelelahan Berat': {
    cls: 'berat', audioId: 'audio-kelelahan-berat', rentang: '> 580 ms',
    arti: 'Reaksi jauh menurun. Risiko kecelakaan kerja meningkat.',
    saran: 'Hentikan tugas berisiko dan laporkan ke supervisor untuk tindak lanjut.',
  },
  'Perlu Ulang Tes': {
    cls: 'ulang', audioId: null, rentang: '< 150 ms',
    arti: 'Waktu reaksi terlalu cepat untuk tes ini, kemungkinan klik dilakukan sebelum warna hijau.',
    saran: 'Ulangi tes dan tunggu warna hijau sebelum klik.',
  },
};
