// Kedua nilai ini memang publik. Data dijaga oleh aturan RLS di supabase/schema.sql.
// JANGAN pernah menaruh secret / service_role key di sini.
const SUPABASE_URL = 'https://qkxcrvbazfyodesuifui.supabase.co';
const SUPABASE_KEY = 'sb_publishable_Efi0vdkwR6BC-maU6YSdOQ_jrpVQo8e'; // isi dengan publishable key (sb_publishable_...) atau anon key

// Login memakai username. Supabase butuh email, jadi username diberi domain fiktif ini.
const EMAIL_DOMAIN = 'akun.invalid'; // harus sama dengan api/users.js
