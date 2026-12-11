-- Membuat admin pertama. Admin berikutnya cukup lewat tombol "Tambah akun".
--
-- 1. Supabase → Authentication → Users → Add user → Create new user
--      Email    : admin@akun.invalid     (bagian sebelum @ = username login)
--      Password : terserah, minimal 8 karakter
--      Centang "Auto Confirm User"
-- 2. Ubah data di bawah, lalu jalankan di SQL Editor.

insert into public.profiles (id, username, nama, gender, umur, jabatan, role)
select id, 'admin', 'Nama Admin', 'Laki-laki', 30, 'Supervisor', 'admin'
from auth.users
where email = 'admin@akun.invalid'
returning username, nama, role; -- harus muncul 1 baris
