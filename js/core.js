/* =============================================================
 * core.js — utilitas, klien REST API (cache SWR, batch, dedup),
 * komponen UI dasar (toast, sheet/modal), GPS, kompres gambar,
 * penulis XLSX mini, pemuat Chart.js.
 * ============================================================= */
(function () {
  'use strict';
  const A = (window.A = window.A || {});

  // ---------------- Penyimpanan lokal ----------------
  const NS = 'absensi.';
  const LS = {
    get(k, d) { try { const v = localStorage.getItem(NS + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(NS + k, JSON.stringify(v)); } catch (e) { /* penuh/privat */ } },
    del(k) { try { localStorage.removeItem(NS + k); } catch (e) { /* abaikan */ } },
    clearPrefix(p) {
      try { Object.keys(localStorage).forEach((k) => { if (k.indexOf(NS + p) === 0) localStorage.removeItem(k); }); } catch (e) { /* abaikan */ }
    }
  };
  A.LS = LS;

  // ---------------- Utilitas teks & waktu ----------------
  A.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  A.ic = (n, c) => `<svg class="ic ${c || ''}" aria-hidden="true"><use href="#i-${n}"/></svg>`;

  const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const HARI3 = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
  const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const BLN3 = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  A.HARI = HARI; A.HARI3 = HARI3; A.BULAN = BULAN; A.BLN3 = BLN3;

  const parts = (s) => { const p = String(s || '').split('-'); return { y: +p[0], m: +p[1], d: +p[2] }; };
  A.dow = (s) => { const p = parts(s); return new Date(Date.UTC(p.y, p.m - 1, p.d, 12)).getUTCDay(); };
  A.addDays = (s, n) => {
    const p = parts(s); const d = new Date(Date.UTC(p.y, p.m - 1, p.d + n, 12));
    return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0');
  };
  A.addMonths = (ym, n) => {
    let y = +ym.slice(0, 4), m = +ym.slice(5, 7) - 1 + n;
    y += Math.floor(m / 12); m = ((m % 12) + 12) % 12;
    return y + '-' + String(m + 1).padStart(2, '0');
  };
  A.tglPanjang = (s) => { if (!s) return ''; const p = parts(s); return `${HARI[A.dow(s)]}, ${p.d} ${BULAN[p.m - 1]} ${p.y}`; };
  A.tglSedang = (s) => { if (!s) return ''; const p = parts(s); return `${p.d} ${BULAN[p.m - 1]} ${p.y}`; };
  A.tglPendek = (s) => { if (!s) return ''; const p = parts(s); return `${p.d} ${BLN3[p.m - 1]} ${p.y}`; };
  A.tglHari = (s) => { const p = parts(s); return { d: p.d, hari: HARI3[A.dow(s)] }; };
  A.rentang = (a, b) => {
    if (!b || a === b) return A.tglPendek(a);
    const x = parts(a), y = parts(b);
    if (x.y === y.y && x.m === y.m) return `${x.d}–${y.d} ${BLN3[x.m - 1]} ${x.y}`;
    if (x.y === y.y) return `${x.d} ${BLN3[x.m - 1]} – ${y.d} ${BLN3[y.m - 1]} ${x.y}`;
    return `${A.tglPendek(a)} – ${A.tglPendek(b)}`;
  };
  A.bulanNama = (ym) => BULAN[+ym.slice(5, 7) - 1] + ' ' + ym.slice(0, 4);
  A.jam = (s) => (s ? String(s).slice(0, 5) : '--:--');
  A.durasi = (m) => { m = Math.round(+m || 0); if (!m) return '—'; return `${Math.floor(m / 60)}j ${m % 60}m`; };
  A.inisial = (n) => String(n || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  A.angka = (n) => Number(n || 0).toLocaleString('id-ID');

  // Waktu server (offset dihitung dari boot) + zona waktu aplikasi
  A.offset = LS.get('offset', 0);
  A.tz = LS.get('tz', 'Asia/Jakarta');
  A.now = () => Date.now() + A.offset;
  const fmtTgl = () => new Intl.DateTimeFormat('en-CA', { timeZone: A.tz, year: 'numeric', month: '2-digit', day: '2-digit' });
  const fmtJam = () => new Intl.DateTimeFormat('en-GB', { timeZone: A.tz, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
  let _ft, _fj;
  A.today = () => (_ft || (_ft = fmtTgl())).format(new Date(A.now()));
  A.clock = () => (_fj || (_fj = fmtJam())).format(new Date(A.now())).replace(/\./g, ':');
  A.setServerTime = (serverNow, tz) => {
    A.offset = serverNow - Date.now(); LS.set('offset', A.offset);
    if (tz && tz !== A.tz) { A.tz = tz; LS.set('tz', tz); _ft = _fj = null; }
  };
  A.relatif = (w) => {
    const m = String(w || '').match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})/);
    if (!m) return '';
    const t = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) - 7 * 3600e3; // WIB
    const s = Math.max(0, (A.now() - t) / 1000);
    if (s < 60) return 'baru saja';
    if (s < 3600) return Math.floor(s / 60) + ' menit lalu';
    if (s < 86400) return Math.floor(s / 3600) + ' jam lalu';
    return Math.floor(s / 86400) + ' hari lalu';
  };

  /** Pil status (warna + label teks, tidak hanya warna). */
  const PILL = {
    'Hadir': 'hadir', 'Terlambat': 'terlambat', 'Izin': 'izin', 'Sakit': 'sakit', 'Cuti': 'cuti', 'Alpa': 'alpa', 'Libur': 'libur',
    'Belum Absen': 'belum', 'Menunggu': 'menunggu', 'Disetujui': 'hadir', 'Ditolak': 'alpa', 'Dibatalkan': 'libur',
    'Lupa absen pulang': 'lupa', 'Mencurigakan': 'curiga', 'Izin Jam': 'izin', 'Aktif': 'hadir', 'Nonaktif': 'libur',
    'Terdaftar': 'hadir', 'Belum': 'belum', 'Admin': 'primary', 'Atasan': 'izin', 'Karyawan': 'libur',
    'Bukti belum lengkap': 'lupa', 'Lengkap': 'hadir'
  };
  A.pill = (s, extra) => `<span class="pill pill-${PILL[s] || 'libur'}${extra ? ' ' + extra : ''}">${s === 'Mencurigakan' ? A.ic('alert-triangle', 'ic-xs') : ''}${A.esc(s)}</span>`;

  // ---------------- Perangkat ----------------
  A.deviceId = (() => {
    let d = LS.get('device');
    if (!d || !/^[A-Za-z0-9-]{16,80}$/.test(d)) {
      d = 'd-' + (crypto.randomUUID ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(''));
      LS.set('device', d);
    }
    return d;
  })();
  A.namaPerangkat = () => {
    const ua = navigator.userAgent;
    let m = ua.match(/Android [\d.]+; ([^;)]+?)(?: Build|\))/);
    if (m && m[1] && m[1] !== 'K') return m[1].trim();
    if (/iPhone/.test(ua)) return 'iPhone';
    if (/iPad/.test(ua)) return 'iPad';
    if (/Android/.test(ua)) return 'Android';
    if (/Windows/.test(ua)) return 'PC Windows';
    if (/Mac OS X/.test(ua)) return 'Mac';
    return 'Perangkat';
  };

  // ---------------- Klien REST API ----------------
  const RUTE_BATCH = ['boot', 'riwayat', 'izinSaya', 'dashboard', 'izinTim', 'rekap', 'masterAdmin', 'logList'];
  A.token = LS.get('token', null);
  A.setToken = (t) => { A.token = t; if (t) LS.set('token', t); else LS.del('token'); };

  class ApiError extends Error {
    constructor(code, message, info) { super(message); this.code = code; this.info = info; }
  }
  A.ApiError = ApiError;

  async function kirim(action, data, opt) {
    opt = opt || {};
    if (!window.GAS_URL || /XXXX/.test(window.GAS_URL)) throw new ApiError('CONFIG', 'GAS_URL belum diisi di js/config.js.');
    const ctrl = new AbortController();
    const to = setTimeout(() => ctrl.abort(), opt.timeout || 30000);
    let res;
    try {
      const r = await fetch(window.GAS_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // WAJIB text/plain → tanpa preflight CORS
        body: JSON.stringify({ action, token: A.token, device: A.deviceId, data: data || {} }),
        redirect: 'follow',
        signal: ctrl.signal,
        keepalive: !!opt.keepalive
      });
      res = await r.json();
    } catch (e) {
      if (e.name === 'AbortError') throw new ApiError('TIMEOUT', 'Server terlalu lama merespons. Periksa koneksi lalu coba lagi.');
      throw new ApiError('JARINGAN', navigator.onLine === false ? 'Anda sedang offline. Periksa koneksi internet.' : 'Gagal terhubung ke server. Coba lagi.');
    } finally { clearTimeout(to); }
    if (res && res.nq) setTimeout(() => kirim('drain', {}, { keepalive: true }).catch(() => {}), 50); // kirim email di luar jalur respons
    if (!res || !res.ok) {
      const err = new ApiError((res && res.code) || 'SERVER', (res && res.message) || 'Terjadi kesalahan.', res && res.info);
      if (err.code === 'SESI' && A.onSesiHabis) A.onSesiHabis(err);
      if (err.code === 'GANTI_PIN' && A.onWajibGantiPin) A.onWajibGantiPin();
      throw err;
    }
    return res.data;
  }

  /** Panggilan tulis langsung (tidak di-batch, tidak di-dedup). */
  A.call = (action, data, opt) => { A._writeEpoch++; return kirim(action, data, opt); };
  A._writeEpoch = 0;

  // Batcher baca: panggilan dalam tick yang sama digabung jadi satu 'batch'
  let antre = [];
  let jadwal = null;
  const inflight = {};
  function flushBatch() {
    const q = antre; antre = []; jadwal = null;
    if (q.length === 1) {
      const c = q[0];
      kirim(c.action, c.data).then(c.res, (e) => {
        if (e.code === 'JARINGAN' || e.code === 'TIMEOUT') kirim(c.action, c.data).then(c.res, c.rej); // 1x coba ulang
        else c.rej(e);
      });
      return;
    }
    kirim('batch', { calls: q.map((c) => ({ action: c.action, data: c.data })) }).then((out) => {
      out.forEach((r, i) => {
        if (r.ok) q[i].res(r.data);
        else {
          const e = new ApiError(r.code, r.message, r.info);
          if (e.code === 'SESI' && A.onSesiHabis) A.onSesiHabis(e);
          q[i].rej(e);
        }
      });
    }, (e) => q.forEach((c) => c.rej(e)));
  }
  /** Panggilan baca: dedup in-flight + batch otomatis. */
  A.read = (action, data) => {
    const key = A._writeEpoch + '|' + action + '|' + JSON.stringify(data || {});
    if (inflight[key]) return inflight[key];
    const p = new Promise((res, rej) => {
      if (RUTE_BATCH.indexOf(action) < 0) { kirim(action, data).then(res, rej); return; }
      antre.push({ action, data, res, rej });
      if (antre.length >= 8) { clearTimeout(jadwal); flushBatch(); } else if (!jadwal) jadwal = setTimeout(flushBatch, 0);
    });
    inflight[key] = p;
    const done = () => { delete inflight[key]; };
    p.then(done, done);
    return p;
  };

  // ---------------- Store SWR (stale-while-revalidate) ----------------
  // Data ditampilkan seketika dari memori/localStorage, lalu diperbarui di latar.
  const store = { data: {}, ts: {} };
  const PERSIST = /^(boot|dashboard|izinTim|masterAdmin|riwayat:|rekap:)/;
  A.store = store;
  A.userKey = () => (A.me ? A.me.id : 'anon');
  A.get = (key) => {
    if (store.data[key] !== undefined) return store.data[key];
    if (PERSIST.test(key)) {
      const v = LS.get('c.' + A.userKey() + '.' + key);
      if (v) { store.data[key] = v.d; store.ts[key] = v.t; return v.d; }
    }
    return undefined;
  };
  A.put = (key, val) => {
    store.data[key] = val; store.ts[key] = Date.now();
    if (PERSIST.test(key)) LS.set('c.' + A.userKey() + '.' + key, { d: val, t: store.ts[key] });
    (A._subs[key] || []).forEach((fn) => { try { fn(val); } catch (e) { console.error(e); } });
  };
  A._subs = {};
  A.sub = (key, fn) => { (A._subs[key] = A._subs[key] || []).push(fn); return () => { A._subs[key] = (A._subs[key] || []).filter((f) => f !== fn); }; };
  A.age = (key) => (store.ts[key] ? Date.now() - store.ts[key] : Infinity);
  const loading = {};
  /** Ambil data: pakai cache bila masih segar, revalidasi di latar bila basi. */
  A.swr = (key, action, data, ttl) => {
    const cur = A.get(key);
    if (cur !== undefined && A.age(key) < (ttl || 30000)) return Promise.resolve(cur);
    if (loading[key]) return loading[key];
    const p = A.read(action, data).then((v) => { A.put(key, v); return v; }).finally(() => { delete loading[key]; });
    loading[key] = p;
    return cur !== undefined ? Promise.resolve(cur) : p;
  };
  A.refresh = (key, action, data) => {
    if (loading[key]) return loading[key];
    const p = A.read(action, data).then((v) => { A.put(key, v); return v; }).finally(() => { delete loading[key]; });
    loading[key] = p;
    return p;
  };
  A.isLoading = (key) => !!loading[key];
  A.invalidate = (...keys) => keys.forEach((k) => { store.ts[k] = 0; });

  // ---------------- UI: toast ----------------
  A.toast = (msg, type) => {
    const host = document.getElementById('toast-host');
    const el = document.createElement('div');
    el.className = 'toast toast-' + (type || 'info');
    el.setAttribute('role', type === 'error' ? 'alert' : 'status');
    const icon = { success: 'check-circle-2', error: 'alert-circle', warn: 'alert-triangle', info: 'info' }[type || 'info'];
    el.innerHTML = A.ic(icon) + '<span>' + A.esc(msg) + '</span>';
    host.appendChild(el);
    requestAnimationFrame(() => el.classList.add('in'));
    setTimeout(() => { el.classList.remove('in'); setTimeout(() => el.remove(), 250); }, type === 'error' ? 5200 : 3200);
  };
  A.err = (e) => A.toast((e && e.message) || 'Terjadi kesalahan.', 'error');

  // ---------------- UI: sheet (bottom sheet di HP, modal di desktop) ----------------
  A.sheet = (opt) => {
    const host = document.getElementById('sheet-host');
    const wrap = document.createElement('div');
    wrap.className = 'sheet-wrap' + (opt.wide ? ' wide' : '');
    wrap.innerHTML = `<div class="sheet-backdrop"></div>
      <section class="sheet" role="dialog" aria-modal="true" aria-label="${A.esc(opt.title || '')}">
        <div class="sheet-grip" aria-hidden="true"></div>
        ${opt.title ? `<header class="sheet-head"><h2>${A.esc(opt.title)}</h2><button class="btn-icon" data-close aria-label="Tutup">${A.ic('x')}</button></header>` : ''}
        <div class="sheet-body">${opt.body || ''}</div>
        ${opt.foot ? `<footer class="sheet-foot">${opt.foot}</footer>` : ''}
      </section>`;
    host.appendChild(wrap);
    const prevFocus = document.activeElement;
    const close = (val) => {
      if (wrap._closed) return; wrap._closed = true;
      wrap.classList.remove('in');
      document.removeEventListener('keydown', onKey);
      setTimeout(() => wrap.remove(), 200);
      if (prevFocus && prevFocus.focus) prevFocus.focus();
      if (opt.onClose) opt.onClose(val);
    };
    const onKey = (e) => { if (e.key === 'Escape' && !opt.persistent) close(); };
    document.addEventListener('keydown', onKey);
    wrap.addEventListener('click', (e) => {
      if (e.target.closest('[data-close]') || (e.target.classList.contains('sheet-backdrop') && !opt.persistent)) close();
    });
    requestAnimationFrame(() => {
      wrap.classList.add('in');
      const f = wrap.querySelector('[autofocus], input:not([type=hidden]), select, textarea, .btn-primary');
      if (f && !('ontouchstart' in window)) f.focus();
    });
    wrap.close = close;
    wrap.$ = (s) => wrap.querySelector(s);
    if (opt.onOpen) opt.onOpen(wrap);
    return wrap;
  };

  A.confirm = (o) => new Promise((resolve) => {
    const s = A.sheet({
      title: o.title,
      body: `<div class="confirm">${o.icon ? `<div class="confirm-ic ${o.danger ? 'danger' : ''}">${A.ic(o.icon)}</div>` : ''}<p>${o.message || ''}</p>
        ${o.input ? `<label class="field"><span>${A.esc(o.input.label)}</span><textarea id="cf-input" rows="3" maxlength="300" placeholder="${A.esc(o.input.placeholder || '')}"></textarea><small class="field-err" id="cf-err"></small></label>` : ''}</div>`,
      foot: `<button class="btn btn-secondary" data-close>Batal</button><button class="btn ${o.danger ? 'btn-danger' : 'btn-primary'}" id="cf-ok">${A.esc(o.ok || 'Ya')}</button>`,
      onClose: (v) => resolve(v === undefined ? false : v)
    });
    s.$('#cf-ok').addEventListener('click', () => {
      if (o.input) {
        const v = s.$('#cf-input').value.trim();
        if (v.length < (o.input.min || 0)) { s.$('#cf-err').textContent = o.input.error || 'Wajib diisi.'; s.$('#cf-input').focus(); return; }
        s.close(v); return;
      }
      s.close(true);
    });
  });

  /** Tombol dalam status memuat (mencegah klik ganda). */
  A.busy = (btn, on, label) => {
    if (!btn) return;
    if (on) {
      btn.dataset.label = btn.innerHTML; btn.disabled = true; btn.classList.add('is-busy');
      btn.innerHTML = '<span class="spinner" aria-hidden="true"></span>' + (label ? '<span>' + A.esc(label) + '</span>' : '');
    } else {
      btn.disabled = false; btn.classList.remove('is-busy');
      if (btn.dataset.label) btn.innerHTML = btn.dataset.label;
    }
  };

  A.skeleton = (rows) => `<div class="skel-wrap" aria-busy="true" aria-label="Memuat">${Array.from({ length: rows || 3 }, () => '<div class="skel"></div>').join('')}</div>`;
  A.kosong = (icon, judul, sub, aksi) => `<div class="empty">${A.ic(icon, 'ic-xl')}<h3>${A.esc(judul)}</h3>${sub ? `<p>${A.esc(sub)}</p>` : ''}${aksi || ''}</div>`;

  // ---------------- GPS ----------------
  A.haversine = (lat1, lng1, lat2, lng2) => {
    const R = 6371000, rad = Math.PI / 180;
    const dLat = (lat2 - lat1) * rad, dLng = (lng2 - lng1) * rad;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  };
  A.geo = {
    watchId: null, last: null, err: null, subs: new Set(),
    start() {
      if (!('geolocation' in navigator)) { this.err = { code: 0, message: 'Perangkat tidak mendukung GPS.' }; this.emit(); return; }
      if (this.watchId != null) { this.emit(); return; }
      this.watchId = navigator.geolocation.watchPosition(
        (p) => { this.err = null; this.last = { lat: p.coords.latitude, lng: p.coords.longitude, akurasi: p.coords.accuracy, t: Date.now() }; this.emit(); },
        (e) => { this.err = e; this.emit(); },
        { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 }
      );
    },
    stop() { if (this.watchId != null) navigator.geolocation.clearWatch(this.watchId); this.watchId = null; },
    restart() { this.stop(); this.last = null; this.err = null; this.emit(); this.start(); },
    emit() { this.subs.forEach((f) => f(this.last, this.err)); },
    sekali() {
      return new Promise((res, rej) => navigator.geolocation.getCurrentPosition(
        (p) => res({ lat: p.coords.latitude, lng: p.coords.longitude, akurasi: p.coords.accuracy }), rej,
        { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 }));
    }
  };

  // ---------------- Gambar ----------------
  /** Kompres gambar → dataURL JPEG (default sisi terpanjang 1600 px). */
  A.kompresGambar = (file, maxDim, quality) => new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, (maxDim || 1600) / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', quality || 0.75));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Gambar tidak bisa dibaca.')); };
    img.src = url;
  });
  A.bacaDataUrl = (file) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
  A.ukuranDataUrl = (d) => Math.round((String(d).split(',')[1] || '').length * 3 / 4);
  A.formatUkuran = (b) => (b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB');

  // ---------------- Penulis XLSX mini (tanpa library) ----------------
  const crcTable = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = (u8) => { let c = 0xffffffff; for (let i = 0; i < u8.length; i++) c = crcTable[(c ^ u8[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  function zip(files) {
    const enc = new TextEncoder(); const chunks = []; const central = []; let offset = 0;
    files.forEach((f) => {
      const name = enc.encode(f.name), data = typeof f.data === 'string' ? enc.encode(f.data) : f.data, crc = crc32(data);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
      h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true);
      chunks.push(new Uint8Array(h.buffer), name, data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
      c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true);
      c.setUint32(42, offset, true);
      central.push(new Uint8Array(c.buffer), name);
      offset += 30 + name.length + data.length;
    });
    const cSize = central.reduce((s, x) => s + x.length, 0);
    const e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
    e.setUint32(12, cSize, true); e.setUint32(16, offset, true);
    return new Blob([...chunks, ...central, new Uint8Array(e.buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }
  const xe = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  const colName = (i) => { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  /** sheets: [{ name, rows: [[...]], widths?: [] }] — baris pertama = header tebal. */
  A.unduhXlsx = (sheets, filename) => {
    const ws = sheets.map((sh) => {
      const rows = sh.rows.map((r, ri) => `<row r="${ri + 1}">` + r.map((v, ci) => {
        const ref = colName(ci) + (ri + 1), st = ri === 0 ? ' s="1"' : '';
        if (typeof v === 'number' && isFinite(v)) return `<c r="${ref}"${st}><v>${v}</v></c>`;
        return `<c r="${ref}" t="inlineStr"${st}><is><t xml:space="preserve">${xe(v == null ? '' : v)}</t></is></c>`;
      }).join('') + '</row>').join('');
      const cols = (sh.widths || sh.rows[0].map(() => 16)).map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('');
      return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${cols}</cols><sheetData>${rows}</sheetData></worksheet>`;
    });
    const files = [
      { name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${ws.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>` },
      { name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
      { name: 'xl/workbook.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s, i) => `<sheet name="${xe(s.name.slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>` },
      { name: 'xl/_rels/workbook.xml.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${ws.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${ws.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
      { name: 'xl/styles.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF2563EB"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf/><xf fontId="1" fillId="2" applyFont="1" applyFill="1"/></cellXfs></styleSheet>' }
    ].concat(ws.map((x, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: x })));
    const blob = zip(files);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = filename;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  };

  // ---------------- Pemuat skrip lambat (Chart.js) ----------------
  const skrip = {};
  A.muatSkrip = (src) => skrip[src] || (skrip[src] = new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = src; s.async = true;
    s.onload = res; s.onerror = () => { delete skrip[src]; rej(new Error('Gagal memuat ' + src)); };
    document.head.appendChild(s);
  }));
  A.muatChart = () => (window.Chart ? Promise.resolve(window.Chart) : A.muatSkrip('js/vendor/chart.umd.min.js').then(() => {
    const C = window.Chart;
    C.defaults.font.family = 'Inter, system-ui, sans-serif';
    C.defaults.font.size = 12;
    C.defaults.animation.duration = 350;
    C.defaults.plugins.legend.labels.usePointStyle = true;
    C.defaults.plugins.legend.labels.boxWidth = 8;
    return C;
  }));
  A.warnaChart = () => {
    const dark = document.documentElement.dataset.theme === 'dark';
    return { hadir: '#16A34A', terlambat: '#F59E0B', izin: '#8B5CF6', alpa: '#EF4444', libur: '#CBD5E1', grid: dark ? '#1F2937' : '#EEF2F7', teks: dark ? '#94A3B8' : '#64748B' };
  };

  /** Debounce sederhana. */
  A.debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
})();
