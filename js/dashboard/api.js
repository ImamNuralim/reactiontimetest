// Semua akses data. Baris yang boleh dibaca dibatasi RLS di database.

export const PAGE_SIZE = 15;
export const db = SUPABASE_KEY ? supabase.createClient(SUPABASE_URL, SUPABASE_KEY) : null;

const PROFILE = 'id, username, nama, gender, umur, jabatan, role, created_at';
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
  .select('id, nama, jabatan, results(avg, kategori, created_at)')
  .eq('role', 'pekerja')
  .order('created_at', { referencedTable: 'results', ascending: false })
  .limit(1, { referencedTable: 'results' }));

export const getUserResults = (id, limit) => unwrap(db.from('results').select(RESULT)
  .eq('worker_id', id).order('created_at', { ascending: false }).limit(limit));

export const getResult = (id) => unwrap(db.from('results')
  .select(`${RESULT}, profiles(id, nama, jabatan)`).eq('id', id).maybeSingle());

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

export async function listResults({ search = '', kategori = '', page = 1, size = PAGE_SIZE }) {
  let query = db.from('results')
    .select(`${RESULT}, profiles!inner(id, nama, jabatan)`, { count: 'exact' })
    .order('created_at', { ascending: false });
  const text = search.trim().replace(/\*/g, '').replace(/[\\%_]/g, '\\$&');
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
