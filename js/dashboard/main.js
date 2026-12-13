// Login, sidebar, dan perpindahan halaman (#/ringkasan, #/skor, #/pengguna, ...).
import { $, initials, roleName, showError, stateBox } from './ui.js';
import { db, getProfile } from './api.js';
import { overviewPage, userDetailPage, userFormPage, usersPage } from './admin.js';
import { scoreDetailPage, scoresPage } from './scores.js';
import { leaveTest, testPage } from './test.js';

const ID = '([0-9a-f-]{36})';
const route = (pattern, page, nav, live = false) => ({ re: new RegExp(`^/${pattern}$`), page, nav, live });

// live: dimuat ulang saat tab browser dibuka lagi, supaya skor baru langsung terlihat
const ROLES = {
  admin: {
    home: '/ringkasan',
    nav: [
      ['Menu'],
      ['/ringkasan', 'Ringkasan', 'ri-dashboard-line'],
      ['/skor', 'Skor', 'ri-bar-chart-2-line'],
      ['/tes', 'Tes waktu reaksi', 'ri-timer-flash-line'],
      ['Kelola'],
      ['/pengguna', 'Pengguna', 'ri-team-line'],
      ['/pengguna/baru', 'Tambah pengguna', 'ri-user-add-line'],
    ],
    routes: [
      route('ringkasan', overviewPage, '/ringkasan', true),
      route('skor', scoresPage, '/skor', true),
      route(`skor/${ID}`, scoreDetailPage, '/skor'),
      route('tes', testPage, '/tes'),
      route('pengguna', usersPage, '/pengguna'),
      route('pengguna/baru', userFormPage, '/pengguna/baru'),
      route(`pengguna/${ID}`, userDetailPage, '/pengguna'),
      route(`pengguna/${ID}/edit`, userFormPage, '/pengguna'),
    ],
  },
  pekerja: {
    home: '/tes',
    nav: [
      ['/tes', 'Tes waktu reaksi', 'ri-timer-flash-line'],
      ['/skor', 'Riwayat skor', 'ri-history-line'],
    ],
    routes: [
      route('tes', testPage, '/tes'),
      route('skor', scoresPage, '/skor'),
      route(`skor/${ID}`, scoreDetailPage, '/skor'),
    ],
  },
};

let me = null;      // profil akun yang login
let current = null; // route yang sedang tampil
let visit = 0;      // penanda supaya respons halaman lama tidak menimpa halaman baru

// ---------- HALAMAN ----------
const go = (path) => {
  if (location.hash === '#' + path) render();
  else location.hash = path;
};

async function render({ silent = false } = {}) {
  if (!me) return;
  const { routes, home } = ROLES[me.role];
  const [path, search] = location.hash.slice(1).split('?');
  const match = routes.find((r) => r.re.test(path));
  if (!match) {
    location.replace('#' + home);
    return;
  }
  const mine = ++visit;
  current = match;
  leaveTest();
  closeMenu();
  $('#nav').querySelectorAll('a').forEach((a) => {
    if (a.hash === '#' + match.nav) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });

  const root = $('#page');
  if (!silent) {
    root.innerHTML = '<div class="state">Memuat...</div>';
    window.scrollTo(0, 0);
  }
  try {
    const page = await match.page({
      me, go, setMe, refresh: render, id: path.match(match.re)[1], query: new URLSearchParams(search),
    });
    if (mine !== visit) return;
    document.title = `${page.title} · reactiontimetest`;
    root.innerHTML = page.html;
    page.mount?.(root);
    if (!silent) root.focus({ preventScroll: true });
  } catch (e) {
    console.error(e);
    if (mine !== visit || silent) return;
    root.innerHTML = stateBox('ri-wifi-off-line', 'Gagal memuat halaman', 'Periksa koneksi lalu coba lagi.', '<button class="btn btn-ghost" id="retry">Coba lagi</button>');
    $('#retry').onclick = () => render();
  }
}

function setMe(profile) {
  me = profile;
  $('#meName').textContent = me.nama;
  $('#meRole').textContent = roleName(me.role);
  $('#meAvatar').textContent = initials(me.nama);
}

// ---------- MENU HP ----------
function setMenu(open) {
  $('#shell').classList.toggle('menu-open', open);
  $('#menuBtn').setAttribute('aria-expanded', open);
}
const closeMenu = () => setMenu(false);

// ---------- LOGIN ----------
function showOnly(id) {
  ['boot', 'login', 'shell'].forEach((x) => { $('#' + x).hidden = x !== id; });
}

function showLogin(message) {
  visit++;
  me = null;
  leaveTest(true);
  if ($('#confirmDialog').open) $('#confirmDialog').close();
  $('#page').innerHTML = '';
  document.title = 'Masuk · reactiontimetest';
  showError($('#loginError'), message);
  showOnly('login');
}

async function enter(userId) {
  let profile;
  try {
    profile = await getProfile(userId);
  } catch (e) {
    console.error(e);
    showLogin('Gagal memuat akun. Periksa koneksi lalu coba lagi.');
    return;
  }
  if (!profile) {
    await db.auth.signOut({ scope: 'local' });
    showLogin('Akun ini belum punya profil. Hubungi admin.');
    return;
  }
  setMe(profile);
  $('#nav').innerHTML = ROLES[me.role].nav.map(([path, label, icon]) => (label
    ? `<a href="#${path}"><i class="${icon}"></i>${label}</a>`
    : `<div class="nav-label">${path}</div>`)).join('');
  showOnly('shell');
  await render();
}

async function onLogin(e) {
  e.preventDefault();
  const form = e.target;
  const button = $('button', form);
  button.disabled = true;
  showError($('#loginError'), '');
  try {
    const { data, error } = await db.auth.signInWithPassword({
      email: `${form.username.value.trim().toLowerCase()}@${EMAIL_DOMAIN}`,
      password: form.password.value,
    });
    if (error) {
      showError($('#loginError'), error.code === 'invalid_credentials'
        ? 'Username atau password salah.'
        : 'Gagal masuk. Periksa koneksi lalu coba lagi.');
      return;
    }
    form.reset();
    await enter(data.user.id);
  } finally {
    button.disabled = false;
  }
}

// ---------- INIT ----------
$('#loginForm').addEventListener('submit', onLogin);
$('#logoutBtn').addEventListener('click', async () => {
  await db.auth.signOut({ scope: 'local' });
  history.replaceState(null, '', location.pathname);
  showLogin();
});
$('#menuBtn').addEventListener('click', () => setMenu(true));
$('#backdrop').addEventListener('click', closeMenu);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });
$('#nav').addEventListener('click', closeMenu);
window.addEventListener('hashchange', () => render());
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && me && current?.live) render({ silent: true });
});

if (!db) {
  $('#boot').textContent = 'Supabase belum dikonfigurasi: isi SUPABASE_KEY di js/config.js.';
} else {
  // Logout dari tab lain atau sesi berakhir
  db.auth.onAuthStateChange((event) => { if (event === 'SIGNED_OUT' && me) showLogin(); });
  const { data: { session } } = await db.auth.getSession();
  if (session) await enter(session.user.id);
  else showLogin();
}
