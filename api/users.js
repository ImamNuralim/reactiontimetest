// Kelola akun, khusus admin:
//   POST   /api/users           buat akun
//   PATCH  /api/users?id=<id>   ubah profil, password opsional (username tetap)
//   DELETE /api/users?id=<id>   hapus akun beserta semua hasil tesnya
// Berjalan di server karena butuh secret key Supabase, yang tidak boleh ada di browser.
// Env: SUPABASE_URL, SUPABASE_SECRET_KEY

const EMAIL_DOMAIN = 'akun.invalid'; // harus sama dengan js/config.js

function reply(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

async function supabase(path, { method = 'GET', body, token, prefer } = {}) {
  const key = process.env.SUPABASE_SECRET_KEY;
  const r = await fetch(process.env.SUPABASE_URL + path, {
    method,
    headers: {
      apikey: key,
      Authorization: `Bearer ${token || key}`,
      'Content-Type': 'application/json',
      ...(prefer && { Prefer: prefer }),
    },
    body: body && JSON.stringify(body),
  });
  const text = await r.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch (e) { /* respons bukan JSON */ }
  return { ok: r.ok, status: r.status, data };
}

function validate(input, isNew) {
  const b = input && typeof input === 'object' ? input : {};
  const str = (v) => (typeof v === 'string' ? v.trim() : '');
  const profile = {
    username: str(b.username).toLowerCase(),
    nama: str(b.nama),
    gender: b.gender,
    umur: Number(b.umur),
    tahun_masuk: Number(b.tahun_masuk),
    role: b.role,
  };
  const password = typeof b.password === 'string' ? b.password : '';

  let error = null;
  if (isNew && !/^[a-z0-9._-]{3,30}$/.test(profile.username)) error = 'Username 3–30 karakter: huruf, angka, titik, strip, atau garis bawah.';
  else if ((isNew || password) && (password.length < 8 || Buffer.byteLength(password) > 72)) error = 'Password harus 8–72 karakter.';
  else if (!profile.nama || profile.nama.length > 100) error = 'Nama wajib diisi (maksimal 100 karakter).';
  else if (!['Laki-laki', 'Perempuan'].includes(profile.gender)) error = 'Gender tidak valid.';
  else if (!Number.isInteger(profile.umur) || profile.umur < 15 || profile.umur > 100) error = 'Umur harus antara 15 dan 100.';
  else if (!Number.isInteger(profile.tahun_masuk) || profile.tahun_masuk < 1950 || profile.tahun_masuk > new Date().getFullYear()) error = 'Tahun masuk kerja tidak valid.';
  else if (!['admin', 'pekerja'].includes(profile.role)) error = 'Peran tidak valid.';
  return { profile, password, error };
}

async function createUser(res, body) {
  const { profile, password, error } = validate(body, true);
  if (error) return reply(res, 400, { error });

  const created = await supabase('/auth/v1/admin/users', {
    method: 'POST',
    body: { email: `${profile.username}@${EMAIL_DOMAIN}`, password, email_confirm: true },
  });
  if (!created.ok) {
    const code = created.data?.error_code;
    if (code === 'email_exists') return reply(res, 409, { error: 'Username sudah dipakai.' });
    if (code === 'weak_password') return reply(res, 400, { error: 'Password terlalu lemah.' });
    throw new Error(`Gagal membuat user (${created.status} ${code || ''})`);
  }

  const saved = await supabase('/rest/v1/profiles', { method: 'POST', body: { id: created.data.id, ...profile } });
  if (!saved.ok) {
    // Jangan tinggalkan akun login tanpa profil
    await supabase(`/auth/v1/admin/users/${created.data.id}`, { method: 'DELETE' });
    throw new Error(`Gagal menyimpan profil (${saved.status} ${saved.data?.message || ''})`);
  }
  return reply(res, 201, { id: created.data.id });
}

async function updateUser(res, id, body, callerId) {
  const { profile, password, error } = validate(body, false);
  if (error) return reply(res, 400, { error });
  // Dengan aturan ini selalu tersisa minimal satu admin
  if (id === callerId && profile.role !== 'admin') return reply(res, 400, { error: 'Anda tidak bisa mengubah peran akun sendiri.' });

  if (password) {
    const changed = await supabase(`/auth/v1/admin/users/${id}`, { method: 'PUT', body: { password } });
    if (changed.status === 404) return reply(res, 404, { error: 'Akun tidak ditemukan.' });
    if (changed.data?.error_code === 'weak_password') return reply(res, 400, { error: 'Password terlalu lemah.' });
    if (!changed.ok) throw new Error(`Gagal mengganti password (${changed.status})`);
  }

  const { username, ...fields } = profile;
  const saved = await supabase(`/rest/v1/profiles?id=eq.${id}`, { method: 'PATCH', body: fields, prefer: 'return=representation' });
  if (!saved.ok) throw new Error(`Gagal mengubah profil (${saved.status} ${saved.data?.message || ''})`);
  if (!saved.data?.length) return reply(res, 404, { error: 'Akun tidak ditemukan.' });
  return reply(res, 200, { id });
}

async function deleteUser(res, id, callerId) {
  if (id === callerId) return reply(res, 400, { error: 'Anda tidak bisa menghapus akun sendiri.' });
  // Profil dan hasil tes ikut terhapus lewat "on delete cascade"
  const removed = await supabase(`/auth/v1/admin/users/${id}`, { method: 'DELETE' });
  if (removed.status === 404) return reply(res, 404, { error: 'Akun tidak ditemukan.' });
  if (!removed.ok) throw new Error(`Gagal menghapus user (${removed.status})`);
  return reply(res, 200, { id });
}

module.exports = async (req, res) => {
  if (!['POST', 'PATCH', 'DELETE'].includes(req.method)) return reply(res, 405, { error: 'Method tidak didukung.' });
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY) {
    return reply(res, 500, { error: 'SUPABASE_URL dan SUPABASE_SECRET_KEY belum diatur di server.' });
  }

  try {
    // Pastikan pemanggil benar-benar admin
    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (!token) return reply(res, 401, { error: 'Silakan login dulu.' });
    const me = await supabase('/auth/v1/user', { token });
    if (!me.ok || !me.data?.id) return reply(res, 401, { error: 'Sesi habis, silakan login lagi.' });
    const caller = await supabase(`/rest/v1/profiles?select=role&id=eq.${me.data.id}`);
    if (!caller.ok) throw new Error(`Gagal membaca profil (${caller.status})`);
    if (caller.data?.[0]?.role !== 'admin') return reply(res, 403, { error: 'Hanya admin yang bisa mengelola akun.' });

    if (req.method === 'POST') return await createUser(res, req.body);

    const id = new URL(req.url, 'http://localhost').searchParams.get('id') || '';
    if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)) return reply(res, 400, { error: 'ID akun tidak valid.' });
    return req.method === 'PATCH'
      ? await updateUser(res, id, req.body, me.data.id)
      : await deleteUser(res, id, me.data.id);
  } catch (e) {
    console.error('[api/users]', e.message);
    return reply(res, 500, { error: 'Terjadi kesalahan di server. Coba lagi.' });
  }
};
