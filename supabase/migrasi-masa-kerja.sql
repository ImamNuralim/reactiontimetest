-- Ganti kolom jabatan dengan tahun masuk kerja. Jalankan SEKALI di Supabase → SQL Editor.
-- Akun lama masa kerjanya kosong; isi lewat dashboard → Pengguna → Edit.

alter table public.profiles add column tahun_masuk int check (tahun_masuk between 1950 and 2100);
alter table public.profiles drop column jabatan;
