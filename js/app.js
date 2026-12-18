/* =============================================================
 * app.js — alur masuk, shell (sidebar/bottom nav), router hash,
 * prefetch & penyegaran latar belakang.
 * ============================================================= */
(function () {
  'use strict';
  const A = window.A;
  const { esc, ic } = A;
  A.pages = A.pages || {};

  // ---------------- Peran & navigasi ----------------
  A.isAdmin = () => A.me && A.me.peran === 'Admin';
  A.isPenyetuju = () => A.me && (A.me.peran === 'Admin' || A.me.peran === 'Atasan');

  const NAV = {
    dashboard: { label: 'Dashboard', icon: 'layout-dashboard', peran: 'penyetuju' },
    beranda: { label: 'Beranda', labelP: 'Absen Saya', short: 'Absen', icon: 'fingerprint', iconK: 'home' },
    persetujuan: { label: 'Persetujuan Izin', short: 'Izin', icon: 'file-check', peran: 'penyetuju', badge: true },
    rekap: { label: 'Rekap & Laporan', short: 'Rekap', icon: 'file-spreadsheet', peran: 'penyetuju' },
    riwayat: { label: 'Riwayat', labelP: 'Riwayat Saya', icon: 'calendar-days' },
    izin: { label: 'Izin', labelP: 'Izin Saya', icon: 'file-text', badgeIzin: true },
    profil: { label: 'Profil', icon: 'user' },
    karyawan: { label: 'Karyawan', icon: 'users', peran: 'admin' },
    lokasi: { label: 'Lokasi & Shift', icon: 'map-pin', peran: 'admin' },
    libur: { label: 'Hari Libur', icon: 'calendar-off', peran: 'admin' },
    template: { label: 'Template Surat', icon: 'file-pen-line', peran: 'admin' },
    pengaturan: { label: 'Pengaturan', icon: 'settings', peran: 'admin' },
    log: { label: 'Log Aktivitas', icon: 'history', peran: 'admin' }
  };
  const boleh = (r) => {
    const n = NAV[r];
    if (!n) return false;
    if (n.peran === 'admin') return A.isAdmin();
    if (n.peran === 'penyetuju') return A.isPenyetuju();
    return true;
  };
  const labelOf = (r) => (A.isPenyetuju() && NAV[r].labelP) || NAV[r].label;
  const iconOf = (r) => (!A.isPenyetuju() && NAV[r].iconK) || NAV[r].icon;
  A.beranda = () => (A.isPenyetuju() ? 'dashboard' : 'beranda');

  function badgeHtml(r) {
    const b = A.boot || {};
    if (NAV[r].badge) return `<span class="badge" data-badge="persetujuan" ${b.izinMenunggu ? '' : 'hidden'}>${b.izinMenunggu || ''}</span>`;
    return '';
  }

  function renderShell() {
    const me = A.me;
    const p = A.boot && A.boot.pengaturan;
    const side = A.isPenyetuju()
      ? [['Utama', ['dashboard', 'beranda', 'persetujuan', 'rekap']], ['Admin', ['karyawan', 'lokasi', 'libur', 'template', 'pengaturan', 'log']], ['Saya', ['riwayat', 'izin', 'profil']]]
      : [['', ['beranda', 'riwayat', 'izin', 'profil']]];
    document.getElementById('sidebar').innerHTML = `
      <div class="side-brand"><span class="logo-box">${ic('map-pin-check')}</span><span>Absensi Karyawan</span></div>
      <nav class="side-nav" aria-label="Menu utama">
        ${side.map(([g, rs]) => {
          const items = rs.filter(boleh);
          if (!items.length) return '';
          return (g ? `<div class="grp">${g}</div>` : '') + items.map((r) =>
            `<a href="#/${r}" data-route="${r}">${ic(iconOf(r))}<span>${labelOf(r)}</span>${badgeHtml(r)}</a>`).join('');
        }).join('')}
      </nav>
      <div class="side-user">
        <span class="avatar dark">${esc(A.inisial(me.nama))}</span>
        <div class="who"><b>${esc(me.nama)}</b><small>${esc(me.peran)}</small></div>
        <button class="btn-icon" data-act="logout" title="Keluar" aria-label="Keluar">${ic('log-out')}</button>
      </div>`;
    document.getElementById('topbar').innerHTML = `
      <h1 id="top-title"></h1>
      <div class="row">
        ${A.isPenyetuju() ? `<a class="btn-icon" href="#/persetujuan" aria-label="Pengajuan izin menunggu" title="Pengajuan menunggu">${ic('bell')}<span class="badge badge-dot" data-badge="persetujuan" ${A.boot && A.boot.izinMenunggu ? '' : 'hidden'}>${(A.boot && A.boot.izinMenunggu) || ''}</span></a>` : ''}
        <a class="row" href="#/profil" style="color:inherit;gap:10px"><span class="avatar">${esc(A.inisial(me.nama))}</span><span class="t-body" style="font-weight:600">${esc(me.nama)}</span></a>
      </div>`;
    const bottom = A.isPenyetuju() ? ['dashboard', 'beranda', 'persetujuan', 'rekap', 'lainnya'] : ['beranda', 'riwayat', 'izin', 'profil'];
    document.getElementById('bottomnav').innerHTML = bottom.map((r) => {
      if (r === 'lainnya') return `<a href="#" data-act="lainnya" data-route="lainnya">${ic('menu')}<span>Lainnya</span></a>`;
      return `<a href="#/${r}" data-route="${r}">${ic(iconOf(r))}<span>${(A.isPenyetuju() && NAV[r].short) || NAV[r].label}</span>${badgeHtml(r)}</a>`;
    }).join('');
    document.title = (p && p.NamaPerusahaan ? p.NamaPerusahaan + ' · ' : '') + 'Absensi Karyawan';
  }

  A.updateBadges = () => {
    const n = (A.boot && A.boot.izinMenunggu) || 0;
    document.querySelectorAll('[data-badge="persetujuan"]').forEach((el) => { el.textContent = n; el.hidden = !n; });
  };

  function menuLainnya() {
    const items = ['riwayat', 'izin', 'profil', 'karyawan', 'lokasi', 'libur', 'template', 'pengaturan', 'log'].filter(boleh);
    const s = A.sheet({
      title: 'Menu lainnya',
      body: `<div class="list">${items.map((r) => `<a class="list-item clickable" href="#/${r}" data-close>${ic(iconOf(r))}<span class="meta"><b>${labelOf(r)}</b></span>${ic('chevron-right', 'ic-sm muted')}</a>`).join('')}</div>`
    });
    s.addEventListener('click', (e) => { if (e.target.closest('a[href^="#/"]')) s.close(); });
  }

  // ---------------- Router ----------------
  let currentRoute = null, currentPage = null, renderSeq = 0;
  function parseHash() {
    const h = (location.hash || '').replace(/^#\/?/, '');
    const [path, q] = h.split('?');
    const parts = path.split('/').filter(Boolean);
    const params = {};
    if (q) q.split('&').forEach((kv) => { const [k, v] = kv.split('='); params[decodeURIComponent(k)] = decodeURIComponent(v || ''); });
    return { route: parts[0] || '', sub: parts[1] || '', params };
  }
  function markActive(route) {
    document.querySelectorAll('[data-route]').forEach((a) => {
      const r = a.dataset.route;
      const on = r === route || (r === 'lainnya' && ['riwayat', 'izin', 'profil', 'karyawan', 'lokasi', 'libur', 'template', 'pengaturan', 'log'].includes(route) && A.isPenyetuju());
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  }
  function navigate() {
    if (!A.me) return;
    const { route, sub, params } = parseHash();
    let r = route;
    if (!r || !A.pages[r] || !boleh(r)) { r = A.beranda(); if (location.hash !== '#/' + r) { history.replaceState(null, '', '#/' + r); } }
    if (currentPage && currentPage.leave) { try { currentPage.leave(); } catch (e) { /* abaikan */ } }
    currentRoute = r; currentPage = A.pages[r];
    markActive(r);
    const t = document.getElementById('top-title');
    if (t) t.textContent = labelOf(r);
    const main = document.getElementById('main');
    main.className = 'main' + (currentPage.fullBleed ? ' full-bleed' : '') + (currentPage.narrow ? ' narrow' : '');
    main.innerHTML = '';
    const seq = ++renderSeq;
    A.isCurrent = () => seq === renderSeq;
    try { currentPage.render(main, { sub, params, seq }); } catch (e) { console.error(e); main.innerHTML = A.kosong('alert-circle', 'Halaman gagal dimuat', e.message); }
    main.classList.add('view-enter');
    setTimeout(() => main.classList.remove('view-enter'), 260);
    window.scrollTo(0, 0);
  }
  A.go = (hash) => { if (location.hash === hash) navigate(); else location.hash = hash; };
  A.rerender = () => navigate();
  window.addEventListener('hashchange', navigate);

  // ---------------- Prefetch saat kursor/jari menyentuh menu ----------------
  const prefetchDone = {};
  function prefetch(route) {
    const p = A.pages[route];
    if (!p || !p.prefetch || !boleh(route)) return;
    if (prefetchDone[route] && Date.now() - prefetchDone[route] < 15000) return;
    prefetchDone[route] = Date.now();
    try { p.prefetch(); } catch (e) { /* abaikan */ }
  }
  ['pointerenter', 'touchstart', 'focusin'].forEach((ev) => document.addEventListener(ev, (e) => {
    const a = e.target && e.target.closest && e.target.closest('a[href^="#/"]');
    if (a) prefetch(a.getAttribute('href').slice(2).split('/')[0]);
  }, { passive: true, capture: true }));

  // ---------------- Aksi global ----------------
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-act]');
    if (!t) return;
    const act = t.dataset.act;
    if (act === 'logout') { e.preventDefault(); A.logout(); }
    if (act === 'lainnya') { e.preventDefault(); menuLainnya(); }
  });

  // ---------------- Boot & sesi ----------------
  function tampil(id) {
    ['splash', 'view-login', 'view-pin', 'app'].forEach((x) => { const el = document.getElementById(x); if (el) el.hidden = x !== id; });
  }

  function terapkanBoot(b) {
    A.boot = b;
    A.me = b.me;
    A.setServerTime(b.serverNow, b.tz);
    A.LS.set('me', b.me);
  }

  /** Muat data awal. Bila ada cache, aplikasi tampil seketika lalu diperbarui di latar. */
  A.mulai = async function () {
    A.me = A.LS.get('me', null);
    const cached = A.me ? A.get('boot') : undefined;
    if (A.token && cached) {
      terapkanBoot(cached);
      // Offset jam dari cache lama tidak dipakai (serverNow sudah basi) — pakai offset tersimpan
      A.offset = A.LS.get('offset', 0);
      bukaApp();
      segarkanBoot().catch(() => {});
      return;
    }
    if (!A.token) { tampilLogin(); return; }
    tampil('splash');
    try { await segarkanBoot(); bukaApp(); } catch (e) {
      if (e.code !== 'SESI' && e.code !== 'GANTI_PIN') { tampilLogin(); A.err(e); }
    }
  };

  async function segarkanBoot() {
    const b = await A.refresh('boot', 'boot');
    terapkanBoot(b);
    A.updateBadges && document.getElementById('app').hidden === false && A.updateBadges();
    return b;
  }
  A.segarkanBoot = segarkanBoot;

  let prefetchTimer = null;
  function bukaApp() {
    tampil('app');
    renderShell();
    navigate();
    // Prefetch data menu lain setelah tampilan pertama selesai (batch → 1 eksekusi server)
    clearTimeout(prefetchTimer);
    prefetchTimer = setTimeout(() => {
      if (A.isPenyetuju()) { prefetch('dashboard'); prefetch('persetujuan'); }
      if (A.isAdmin()) prefetch('karyawan');
    }, 400);
  }

  // Bila sesi habis di tengah jalan
  A.onSesiHabis = () => {
    if (!A.token) return;
    A.setToken(null);
    A.toast('Sesi berakhir. Silakan masuk kembali.', 'warn');
    tampilLogin();
  };
  A.onWajibGantiPin = () => tampilGantiPin('');

  A.logout = async function () {
    const ok = await A.confirm({ title: 'Keluar dari aplikasi?', message: 'Anda perlu memasukkan ID dan PIN lagi untuk masuk.', ok: 'Keluar', danger: true, icon: 'log-out' });
    if (!ok) return;
    A.call('logout').catch(() => {});
    A.LS.clearPrefix('c.' + A.userKey());
    A.store.data = {}; A.store.ts = {};
    A.setToken(null); A.me = null; A.boot = null; A.LS.del('me');
    A.geo.stop();
    tampilLogin();
  };

  // ---------------- Halaman Login ----------------
  function tampilLogin() {
    tampil('view-login');
    const v = document.getElementById('view-login');
    const lastId = A.LS.get('lastId', '');
    v.innerHTML = `
      <div class="auth">
        <aside class="auth-brand">
          <div class="row" style="gap:12px;font-weight:700"><span class="logo-box" style="background:rgba(255,255,255,.18)">${ic('map-pin-check')}</span>Absensi Karyawan</div>
          <div><h2>Absen cepat, tepat lokasi</h2><p>Validasi GPS radius kantor dan perangkat terdaftar untuk kehadiran yang akurat.</p></div>
          <small style="opacity:.7">Google Apps Script &amp; Google Sheets</small>
          <svg class="rings" viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="96" fill="none" stroke="#fff" stroke-width="1" stroke-dasharray="4 4"/><circle cx="100" cy="100" r="64" fill="none" stroke="#fff" stroke-width="1"/><circle cx="100" cy="100" r="32" fill="#fff" fill-opacity=".2"/></svg>
        </aside>
        <div class="auth-panel">
          <div class="auth-logo"><span class="logo-box">${ic('map-pin-check')}</span>
            <div><h1 class="t-h1">Absensi Karyawan</h1><p class="t-body muted" id="login-company">${esc((A.LS.get('company', '')) || 'Masuk untuk mulai absen')}</p></div></div>
          <form class="auth-card" id="login-form" novalidate>
            <div id="login-alert" hidden></div>
            <label class="field"><span>ID Karyawan</span>
              <div class="input-icon">${ic('user')}<input id="lg-id" name="id" autocomplete="username" autocapitalize="characters" placeholder="mis. K001" value="${esc(lastId)}" required></div></label>
            <label class="field"><span>PIN</span>
              <div class="input-icon">${ic('lock')}<input id="lg-pin" name="pin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="current-password" placeholder="6 digit angka" required>
              <button type="button" class="btn-icon" id="lg-eye" aria-label="Tampilkan PIN">${ic('eye')}</button></div>
              <small class="field-err" id="lg-err"></small></label>
            <button class="btn btn-primary btn-block" id="lg-btn" type="submit">Masuk</button>
            <p class="t-cap" style="text-align:center">Lupa PIN? Hubungi Admin untuk reset.</p>
          </form>
          <p class="auth-foot">HP pertama yang dipakai login akan terdaftar ke akun Anda.</p>
        </div>
      </div>`;
    const f = v.querySelector('#login-form'), pin = v.querySelector('#lg-pin'), id = v.querySelector('#lg-id');
    setTimeout(() => (lastId ? pin : id).focus(), 50);
    pin.addEventListener('input', () => { pin.value = pin.value.replace(/\D/g, '').slice(0, 6); });
    v.querySelector('#lg-eye').addEventListener('click', () => { pin.type = pin.type === 'password' ? 'text' : 'password'; });
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const alert = v.querySelector('#lg-alert') || v.querySelector('#login-alert');
      alert.hidden = true; v.querySelector('#lg-err').textContent = '';
      const idv = id.value.trim().toUpperCase(), pv = pin.value;
      if (!idv) { id.focus(); v.querySelector('#lg-err').textContent = 'ID Karyawan wajib diisi.'; return; }
      if (!/^\d{6}$/.test(pv)) { pin.focus(); v.querySelector('#lg-err').textContent = 'PIN harus 6 digit angka.'; return; }
      const btn = v.querySelector('#lg-btn');
      A.busy(btn, true, 'Memeriksa…');
      try {
        const d = await A.call('login', { id: idv, pin: pv, namaPerangkat: A.namaPerangkat() });
        A.setToken(d.token); A.LS.set('lastId', idv);
        A.me = d.me; A.LS.set('me', d.me);
        if (d.wajibGantiPin) { tampilGantiPin(pv); return; }
        tampil('splash');
        await segarkanBoot();
        bukaApp();
      } catch (err) {
        A.busy(btn, false);
        const map = {
          TERKUNCI: ['alert-danger', 'shield-alert', 'Akun dikunci sementara', err.message],
          DEVICE_OTHER: ['alert-danger', 'smartphone', 'Akun ini terdaftar di HP lain', 'Minta Admin mereset perangkat bila Anda berganti HP.'],
          DEVICE_TAKEN: ['alert-danger', 'smartphone', 'HP ini milik akun lain', err.message],
          DEVICE_USED: ['alert-warn', 'smartphone', 'HP ini sudah dipakai akun lain hari ini', 'Gunakan HP Anda sendiri untuk absen.']
        };
        if (map[err.code]) {
          const [cls, icon, t, m] = map[err.code];
          alert.className = 'alert ' + cls; alert.hidden = false;
          alert.innerHTML = `${ic(icon)}<div><b>${esc(t)}</b><br>${esc(m)}</div>`;
        } else {
          v.querySelector('#lg-err').textContent = err.message;
          if (err.code === 'PIN_SALAH') { pin.value = ''; pin.focus(); }
        }
      }
    });
  }

  // ---------------- Ganti PIN wajib (login pertama / setelah reset) ----------------
  function tampilGantiPin(pinLama) {
    tampil('view-pin');
    const v = document.getElementById('view-pin');
    v.innerHTML = `<div class="auth"><div class="auth-panel">
      <div class="auth-logo"><span class="logo-box">${ic('shield-check')}</span>
        <div><h1 class="t-h1">Buat PIN Baru</h1><p class="t-body muted">Demi keamanan, ganti PIN bawaan sebelum mulai absen.</p></div></div>
      ${A.pages._formPin({ pinLama, tombol: 'Simpan PIN' })}
      <button class="btn btn-ghost btn-block" data-act="logout-force" style="margin-top:8px">Batal & keluar</button>
    </div></div>`;
    A.pages._bindFormPin(v, async () => {
      A.toast('PIN berhasil diganti.', 'success');
      tampil('splash');
      try { await segarkanBoot(); bukaApp(); } catch (e) { A.err(e); tampilLogin(); }
    });
    v.querySelector('[data-act="logout-force"]').addEventListener('click', () => { A.setToken(null); tampilLogin(); });
  }

  // ---------------- Segarkan saat kembali ke aplikasi ----------------
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !A.token || !A.me) return;
    if (A.age('boot') > 60000) segarkanBoot().then(() => { if (currentPage && currentPage.onBoot) currentPage.onBoot(); }).catch(() => {});
    if (currentPage && currentPage.onVisible) currentPage.onVisible();
  });

  // ---------------- Status jaringan ----------------
  function netbar() {
    let el = document.getElementById('netbar');
    if (navigator.onLine) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('div'); el.id = 'netbar'; el.className = 'netbar'; el.textContent = 'Anda sedang offline — data yang tampil adalah data terakhir.'; document.body.appendChild(el); }
  }
  window.addEventListener('online', () => { netbar(); if (A.me) segarkanBoot().catch(() => {}); });
  window.addEventListener('offline', netbar);

  // ---------------- Tema ----------------
  A.setTema = (t) => { document.documentElement.dataset.theme = t; A.LS.set('tema', t); const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = t === 'dark' ? '#0B1220' : '#2563EB'; };

  // ---------------- Service worker (cache aset statis → buka instan) ----------------
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }

  document.addEventListener('DOMContentLoaded', () => { netbar(); A.mulai(); });
})();
