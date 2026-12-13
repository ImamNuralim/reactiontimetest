// Semua akses data. Baris yang boleh dibaca dibatasi RLS di database.

export const PAGE_SIZE = 15;
export const db = SUPABASE_KEY ? supabase.createClient(SUPABASE_URL, SUPABASE_KEY) : null;

const PROFILE = 'id, username, nama, gender, umur, tahun_masuk, role, created_at';
const RESULT = 'id, worker_id, avg, kategori, trials, created_at';

async function unwrap(query) {
  const { data, error } = await query;
  if (error) throw error;
  return data;
}

export const getProfile = (id) => unwrap(db.from('profiles').select(PROFILE).eq('id', id).maybeSingle());
export const getUsers = () => unwrap(db.from('profiles').select(PROFILE).order('nama'));

// Pekerja beserta satu hasil terbarunya (w.results[0])
export const getWorkersWithLatest = () => unwrap(db.from('profiles')
  .select('id, nama, tahun_masuk, results(avg, kategori, created_at)')
  .eq('role', 'pekerja')
  .order('created_at', { referencedTable: 'results', ascending: false })
  .limit(1, { referencedTable: 'results' }));

export const getUserResults = (id, limit) => unwrap(db.from('results').select(RESULT)
  .eq('worker_id', id).order('created_at', { ascending: false }).limit(limit));

export const getResult = (id) => unwrap(db.from('results')
  .select(`${RESULT}, profiles(id, nama, tahun_masuk)`).eq('id', id).maybeSingle());

// Supabase mengembalikan maksimal 1000 baris per permintaan, jadi diambil bertahap.
export async function getScoresSince(date) {
  const size = 1000;
  const all = [];
  for (;;) {
    const rows = await unwrap(db.from('results').select('avg, created_at')
      .gte('created_at', date.toISOString()).order('created_at').order('id')
      .range(all.length, all.length + size - 1));
    all.push(...rows);
    if (rows.length < size) return all;
  }
}

const likeText = (search) => search.trim().replace(/\*/g, '').replace(/[\\%_]/g, '\\$&');

export async function listResults({ search = '', kategori = '', page = 1, size = PAGE_SIZE }) {
  let query = db.from('results')
    .select(`${RESULT}, profiles!inner(id, nama, tahun_masuk)`, { count: 'exact' })
    .order('created_at', { ascending: false });
  const text = likeText(search);
  if (text) query = query.ilike('profiles.nama', `%${text}%`);
  if (kategori) query = query.eq('kategori', kategori);

  const { data, count, error } = await query.range((page - 1) * size, page * size - 1);
  // Halaman sudah tidak ada, misalnya karena data dihapus
  if (error?.code === 'PGRST103' && page > 1) return listResults({ search, kategori, size });
  if (error) throw error;
  return { rows: data, count, page };
}

export const saveResult = (trials) => unwrap(db.from('results').insert({ trials }).select(RESULT).single());

// ---------- KELOLA AKUN (lewat api/users.js) ----------
async function usersApi(method, id, body) {
  const { data: { session } } = await db.auth.getSession();
  let res;
  try {
    res = await fetch('/api/users' + (id ? `?id=${id}` : ''), {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token || ''}` },
      body: body && JSON.stringify(body),
    });
  } catch (e) {
    throw new Error('Tidak bisa menghubungi server. Periksa koneksi lalu coba lagi.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Permintaan gagal. Coba lagi.');
  return data;
}
export const createUser = (body) => usersApi('POST', null, body);
export const updateUser = (id, body) => usersApi('PATCH', id, body);
export const deleteUser = (id) => usersApi('DELETE', id);

// Id semua hasil yang cocok dengan filter, untuk "pilih semua". Bertahap per 1000 baris.
export async function getResultIds({ search = '', kategori = '', workerId = '' } = {}) {
  const size = 1000;
  const all = [];
  for (;;) {
    let query = db.from('results').select('id, profiles!inner(id)').order('created_at', { ascending: false }).order('id');
    const text = likeText(search);
    if (text) query = query.ilike('profiles.nama', `%${text}%`);
    if (kategori) query = query.eq('kategori', kategori);
    if (workerId) query = query.eq('worker_id', workerId);
    const rows = await unwrap(query.range(all.length, all.length + size - 1));
    all.push(...rows.map((r) => r.id));
    if (rows.length < size) return all;
  }
}

// Hasil lengkap (dengan data pekerja) untuk diunduh, terbaru dulu. Id dikirim per 150 supaya URL tidak terlalu panjang.
export async function getResultsByIds(ids) {
  const all = [];
  for (let i = 0; i < ids.length; i += 150) {
    all.push(...await unwrap(db.from('results')
      .select(`${RESULT}, profiles(id, nama, username, gender, umur, tahun_masuk)`)
      .in('id', ids.slice(i, i + 150))));
  }
  return all.sort((a, b) => b.created_at.localeCompare(a.created_at));
}
