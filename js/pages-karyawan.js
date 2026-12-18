/* =============================================================
 * pages-karyawan.js — Beranda (absen GPS), Riwayat, Izin, Profil
 * ============================================================= */
(function () {
  'use strict';
  const A = window.A;
  const { esc, ic } = A;
  const P = (A.pages = A.pages || {});

  /** Simpan perubahan boot ke cache (agar buka ulang tetap instan). */
  const simpanBoot = () => { if (A.boot) A.put('boot', A.boot); };

  // =============================================================
  // BERANDA — jam, status hari ini, jarak GPS, tombol absen besar
  // =============================================================
  let timerJam = null, unsubGeo = null;

  P.beranda = {
    fullBleed: true,
    render(main) {
      const b = A.boot, me = b.me, sh = b.shift;
      main.innerHTML = `
        <header class="hero">
          <div class="hero-top">
            <div><h1 class="t-h3">Halo, ${esc(me.nama)}</h1><small>Shift ${esc(sh.nama)} ${esc(sh.masuk)}–${esc(sh.pulang)}</small></div>
            <a href="#/profil" class="avatar" aria-label="Profil">${esc(A.inisial(me.nama))}</a>
          </div>
          <div class="hero-clock"><div class="t-display" id="jam-live">${A.clock()}</div><p id="tgl-live">${A.tglPanjang(A.today())}</p></div>
        </header>
        <div class="beranda">
          <article class="card" id="card-hari-ini"></article>
          <div id="zona-absen" class="stack"></div>
        </div>`;
      renderHariIni();
      renderZona();
      clearInterval(timerJam);
      const elJam = main.querySelector('#jam-live'), elTgl = main.querySelector('#tgl-live');
      let tglTerakhir = A.today();
      timerJam = setInterval(() => {
        elJam.textContent = A.clock();
        const t = A.today();
        if (t !== tglTerakhir) { tglTerakhir = t; elTgl.textContent = A.tglPanjang(t); A.segarkanBoot().then(() => A.isCurrent() && A.rerender()).catch(() => {}); }
      }, 1000);
    },
    leave() {
      clearInterval(timerJam); timerJam = null;
      if (unsubGeo) { unsubGeo(); unsubGeo = null; }
      A.geo.stop();
    },
    onBoot() { renderHariIni(); renderZona(); },
    onVisible() { if (A.geo.watchId == null && perluGps()) A.geo.start(); }
  };

  function statusHariIni() {
    const h = A.boot.hariIni;
    if (h.absen && h.absen.status) return h.absen.status;
    if (h.izin) return h.izin.jenis === 'Izin Jam' ? 'Belum Absen' : h.izin.jenis;
    if (!h.kerja) return 'Libur';
    return 'Belum Absen';
  }

  function renderHariIni() {
    const el = document.getElementById('card-hari-ini');
    if (!el) return;
    const a = A.boot.hariIni.absen || {};
    const ket = String(a.ket || '');
    el.innerHTML = `
      <div class="row-between"><h2 class="t-h3">Hari ini</h2>
        <div class="row" style="gap:6px">${ket.includes('Mencurigakan') ? A.pill('Mencurigakan') : ''}${A.pill(statusHariIni())}</div></div>
      <div class="today-row">
        <div class="today-cell">${ic('log-in')}<div><small class="t-cap">Masuk</small><b>${A.jam(a.masuk)}</b></div></div>
        <div class="today-cell">${ic('log-out')}<div><small class="t-cap">Pulang</small><b>${A.jam(a.pulang)}</b></div></div>
      </div>
      ${a.terlambat ? `<p class="t-cap" style="margin-top:8px">Terlambat ${a.terlambat} menit</p>` : ''}`;
  }

  function perluGps() {
    const h = A.boot.hariIni;
    if (!h.kerja || (h.izin && h.izin.jenis !== 'Izin Jam')) return false;
    const a = h.absen;
    if (a && ['Izin', 'Sakit', 'Cuti'].includes(a.status)) return false;
    return !(a && a.masuk && a.pulang);
  }

  function renderZona() {
    const z = document.getElementById('zona-absen');
    if (!z) return;
    const h = A.boot.hariIni, a = h.absen;
    if (unsubGeo) { unsubGeo(); unsubGeo = null; }
    if (!h.kerja) {
      A.geo.stop();
      z.innerHTML = `<article class="card done-card" style="background:var(--primary-soft)"><div class="ok-ic" style="background:var(--surface);color:var(--primary)">${ic('calendar-heart')}</div>
        <h3 class="t-h3">Hari ini libur${h.alasan ? ': ' + esc(h.alasan) : ''}</h3><p class="t-body muted">Tidak perlu melakukan absen hari ini.</p></article>`;
      return;
    }
    if ((h.izin && h.izin.jenis !== 'Izin Jam') || (a && ['Izin', 'Sakit', 'Cuti'].includes(a.status))) {
      A.geo.stop();
      const j = (h.izin && h.izin.jenis) || a.status;
      z.innerHTML = `<article class="card done-card"><div class="ok-ic" style="background:var(--izin-bg);color:var(--izin-tx)">${ic('file-check')}</div>
        <h3 class="t-h3">Anda tercatat ${esc(j)} hari ini</h3><p class="t-body muted">Pengajuan sudah disetujui. Semoga semuanya baik.</p></article>`;
      return;
    }
    if (a && a.masuk && a.pulang) {
      A.geo.stop();
      z.innerHTML = `<article class="card done-card"><div class="ok-ic">${ic('check')}</div>
        <h3 class="t-h3">Absen hari ini selesai</h3>
        <p class="t-body muted">Masuk ${A.jam(a.masuk)} · Pulang ${A.jam(a.pulang)} · ${A.durasi(a.durasi)} kerja</p>
        <a class="btn btn-ghost" href="#/riwayat" style="margin-top:8px">Lihat riwayat ${ic('chevron-right', 'ic-sm')}</a></article>`;
      return;
    }
    const lok = A.boot.lokasi;
    if (!lok || !isFinite(lok.lat) || !isFinite(lok.lng) || (!lok.lat && !lok.lng)) {
      z.innerHTML = `<div class="alert alert-warn">${ic('map-pin-off')}<div><b>Titik kantor belum diatur</b><br>Admin perlu mengatur lokasi kantor terlebih dahulu.</div></div>`;
      return;
    }
    const pulang = !!(a && a.masuk);
    z.innerHTML = `<div id="loc-card"></div>
      <section class="cta-zone">
        <div class="cta-ring ${pulang ? 'pulang' : ''}" id="cta-ring">
          <button class="cta ${pulang ? 'pulang' : ''}" id="btn-absen" disabled>${ic(pulang ? 'log-out' : 'fingerprint')}<span>${pulang ? 'ABSEN PULANG' : 'ABSEN MASUK'}</span></button>
        </div>
        <button class="btn btn-ghost" id="btn-refresh-gps">${ic('refresh-cw', 'ic-sm')}Perbarui lokasi</button>
      </section>`;
    z.querySelector('#btn-refresh-gps').addEventListener('click', () => A.geo.restart());
    z.querySelector('#btn-absen').addEventListener('click', () => absen(pulang ? 'pulang' : 'masuk'));
    unsubGeo = (() => { const f = (pos, err) => renderLokasi(pos, err); A.geo.subs.add(f); return () => A.geo.subs.delete(f); })();
    renderLokasi(A.geo.last, A.geo.err);
    A.geo.start();
  }

  function radar(jarak, radius, warna) {
    const r = 24, rel = Math.min(1.6, jarak / Math.max(radius, 1));
    const ang = -0.7, x = 28 + Math.cos(ang) * r * rel, y = 28 + Math.sin(ang) * r * rel;
    return `<svg width="56" height="56" viewBox="0 0 56 56" aria-hidden="true"><circle cx="28" cy="28" r="${r}" stroke="${warna}" stroke-width="1.5" stroke-dasharray="4 3" fill="${warna}" fill-opacity=".08"/><circle cx="28" cy="28" r="4" fill="${warna}"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.5" fill="#2563EB" stroke="#fff" stroke-width="1.5"/></svg>`;
  }

  function renderLokasi(pos, err) {
    const el = document.getElementById('loc-card'), btn = document.getElementById('btn-absen'), ring = document.getElementById('cta-ring');
    if (!el || !btn) return;
    const lok = A.boot.lokasi;
    let ok = false;
    if (err && (err.code === 1 || err.code === 2 || err.code === 0)) {
      el.innerHTML = `<article class="loc-card warn" style="flex-direction:column;align-items:stretch">
        <div class="row">${'<span class="loc-ic">' + ic('locate-off') + '</span>'}<h3>${err.code === 1 ? 'Izin lokasi ditolak' : 'Lokasi tidak aktif'}</h3></div>
        <ol><li>Buka Pengaturan perangkat</li><li>Aktifkan Lokasi (GPS) dengan akurasi tinggi</li><li>Izinkan akses lokasi untuk browser / situs ini</li></ol>
        <button class="btn btn-primary btn-block" style="margin-top:12px" id="gps-retry">Coba Lagi</button></article>`;
      el.querySelector('#gps-retry').addEventListener('click', () => A.geo.restart());
    } else if (!pos) {
      el.innerHTML = `<article class="loc-card wait"><div class="row grow"><span class="loc-ic">${ic('locate')}</span><div class="grow"><h3>Mencari lokasi…</h3><div class="skel skel-line" style="width:60%;margin-top:6px"></div></div></div></article>`;
    } else {
      const jarak = Math.round(A.haversine(pos.lat, pos.lng, lok.lat, lok.lng));
      const acc = Math.round(pos.akurasi);
      if (jarak > lok.radius) {
        el.innerHTML = `<article class="loc-card far"><div class="row grow"><span class="loc-ic">${ic('map-pin-off')}</span><div><h3>Anda ${A.angka(jarak)} m dari kantor</h3>
          <small class="t-cap">Akurasi GPS ±${acc} m</small><div style="margin-top:4px">${A.pill('Di luar radius', 'pill-alpa')}</div></div></div>${radar(jarak, lok.radius, '#DC2626')}</article>`;
      } else if (acc > lok.maksAkurasi) {
        el.innerHTML = `<article class="loc-card warn"><div class="row grow"><span class="loc-ic">${ic('locate')}</span><div><h3>Sinyal GPS kurang akurat (±${acc} m)</h3>
          <small class="t-body">Anda ±${jarak} m dari kantor. Mendekatlah ke jendela/pintu, lalu tunggu sebentar.</small></div></div></article>`;
      } else {
        ok = true;
        el.innerHTML = `<article class="loc-card ok"><div class="row grow"><span class="loc-ic">${ic('map-pin')}</span><div><h3>Anda ${jarak} m dari kantor</h3>
          <small class="t-cap">Akurasi GPS ±${acc} m</small><div style="margin-top:4px"><span class="pill pill-hadir">Dalam radius</span></div></div></div>${radar(jarak, lok.radius, '#16A34A')}</article>`;
      }
    }
    if (!btn.classList.contains('is-busy')) btn.disabled = !ok;
    if (ring) ring.classList.toggle('live', ok);
  }

  async function absen(jenis) {
    const btn = document.getElementById('btn-absen');
    const pos = A.geo.last;
    if (!pos) return A.toast('Lokasi belum terbaca.', 'warn');
    // Cegah salah tekan: absen pulang sebelum jam pulang shift perlu konfirmasi
    if (jenis === 'pulang' && A.clock().slice(0, 5) < A.boot.shift.pulang) {
      const ok = await A.confirm({ title: 'Pulang lebih awal?', icon: 'log-out',
        message: `Jam pulang shift Anda ${esc(A.boot.shift.pulang)}. Absen pulang sekarang akan tercatat <b>pulang cepat</b> (kecuali ada izin jam yang disetujui).`, ok: 'Ya, absen pulang' });
      if (!ok) return;
    }
    let foto = null;
    if (A.boot.pengaturan.WajibSelfie === 'Ya') {
      foto = await ambilSelfie();
      if (!foto) return;
    }
    A.busy(btn, true);
    if (navigator.vibrate) navigator.vibrate(15);
    try {
      const d = await A.call('absen', { jenis, lat: pos.lat, lng: pos.lng, akurasi: pos.akurasi, foto, namaPerangkat: A.namaPerangkat() });
      // Perbarui state lokal seketika (tanpa memuat ulang boot)
      A.boot.hariIni.absen = d.absen;
      const rows = A.boot.riwayat.rows.filter((r) => r.tanggal !== d.absen.tanggal);
      rows.push(d.absen); A.boot.riwayat.rows = rows;
      simpanBoot();
      A.invalidate('dashboard', 'rekap:' + A.today().slice(0, 7));
      if (navigator.vibrate) navigator.vibrate([20, 40, 20]);
      A.sheet({
        body: `<div class="done-card"><div class="ok-ic">${ic('check')}</div><h3 class="t-h2">${esc(d.pesan)}</h3>
          <p class="t-body" style="margin-top:4px">${A.jam(jenis === 'masuk' ? d.absen.masuk : d.absen.pulang)} — ${esc(jenis === 'masuk' ? d.absen.status : A.durasi(d.absen.durasi) + ' kerja')}</p></div>`,
        foot: '<button class="btn btn-primary" data-close>Selesai</button>'
      });
      renderHariIni(); renderZona();
    } catch (e) {
      A.busy(btn, false);
      if (e.code === 'SUDAH' || e.code === 'BELUM_MASUK') A.segarkanBoot().then(() => { renderHariIni(); renderZona(); }).catch(() => {});
      A.err(e);
      renderLokasi(A.geo.last, A.geo.err);
    }
  }

  /** Kamera depan → foto ±100 KB (tidak bisa dari galeri). */
  function ambilSelfie() {
    return new Promise((resolve) => {
      let stream = null, hasil = null;
      const s = A.sheet({
        title: 'Foto selfie',
        body: `<div class="selfie-box"><video id="sf-v" autoplay playsinline muted></video><img id="sf-img" hidden alt="Pratinjau selfie"><div class="frame"></div></div>
          <p class="t-cap" style="text-align:center;margin-top:8px" id="sf-msg">Posisikan wajah di dalam bingkai</p>`,
        foot: '<button class="btn btn-secondary" id="sf-ulang" hidden>Ulangi</button><button class="btn btn-primary" id="sf-ambil">' + ic('camera') + 'Ambil Foto</button>',
        onClose: () => { if (stream) stream.getTracks().forEach((t) => t.stop()); resolve(hasil); }
      });
      const v = s.$('#sf-v'), img = s.$('#sf-img'), bAmbil = s.$('#sf-ambil'), bUlang = s.$('#sf-ulang');
      navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 720 } }, audio: false })
        .then((st) => { stream = st; v.srcObject = st; })
        .catch(() => { s.$('#sf-msg').textContent = 'Kamera tidak bisa dibuka. Izinkan akses kamera di browser.'; bAmbil.disabled = true; });
      let data = null;
      bAmbil.addEventListener('click', () => {
        if (data) { hasil = data; s.close(); return; }
        if (!v.videoWidth) return;
        const c = document.createElement('canvas'); const w = 480; c.width = w; c.height = Math.round(v.videoHeight * w / v.videoWidth);
        c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
        data = c.toDataURL('image/jpeg', 0.7);
        img.src = data; img.hidden = false; v.hidden = true; bUlang.hidden = false;
        bAmbil.innerHTML = ic('check') + 'Pakai Foto';
      });
      bUlang.addEventListener('click', () => { data = null; img.hidden = true; v.hidden = false; bUlang.hidden = true; bAmbil.innerHTML = ic('camera') + 'Ambil Foto'; });
    });
  }

  // =============================================================
  // RIWAYAT ABSEN
  // =============================================================
  let bulanRiwayat = null;

  function hariKerjaBulan(ym) {
    const hk = String(A.boot.pengaturan.HariKerja || '1,2,3,4,5').split(',').map(Number);
    const libur = new Set((A.boot.libur || []).map((l) => l.tanggal));
    const today = A.today();
    let d = ym + '-01', n = 0;
    while (d.slice(0, 7) === ym && d <= today) { if (hk.includes(A.dow(d)) && !libur.has(d)) n++; d = A.addDays(d, 1); }
    return n;
  }

  P.riwayat = {
    prefetch() { const ym = A.addMonths(A.today().slice(0, 7), -1); A.swr('riwayat:' + ym, 'riwayat', { bulan: ym }, 300000); },
    render(main) {
      const cur = A.today().slice(0, 7);
      if (!bulanRiwayat) bulanRiwayat = cur;
      const ym = bulanRiwayat;
      main.innerHTML = `
        <div class="mobile-head"><h1>Riwayat Absen</h1></div>
        <div class="stack-lg">
          <div class="card">
            <div class="month-nav">
              <button class="btn-icon" id="rw-prev" aria-label="Bulan sebelumnya">${ic('chevron-left')}</button>
              <b>${A.bulanNama(ym)}</b>
              <button class="btn-icon" id="rw-next" aria-label="Bulan berikutnya" ${ym >= cur ? 'disabled style="opacity:.3"' : ''}>${ic('chevron-right')}</button>
            </div>
            <div id="rw-ring" style="margin-top:12px"></div>
          </div>
          <div class="card" id="rw-list">${A.skeleton(4)}</div>
        </div>`;
      main.querySelector('#rw-prev').addEventListener('click', () => { bulanRiwayat = A.addMonths(ym, -1); A.rerender(); });
      main.querySelector('#rw-next').addEventListener('click', () => { if (ym < cur) { bulanRiwayat = A.addMonths(ym, 1); A.rerender(); } });
      if (ym === cur) tampilRiwayat(A.boot.riwayat.rows, ym);
      else {
        const c = A.get('riwayat:' + ym);
        if (c) tampilRiwayat(c.rows, ym);
        A.swr('riwayat:' + ym, 'riwayat', { bulan: ym }, 300000).then((d) => { if (A.isCurrent() && bulanRiwayat === ym) tampilRiwayat(d.rows, ym); }).catch(A.err);
      }
    },
    onBoot() { if (bulanRiwayat === A.today().slice(0, 7)) tampilRiwayat(A.boot.riwayat.rows, bulanRiwayat); }
  };

  function ringSvg(pct, warna) {
    const r = 38, c = 2 * Math.PI * r, off = c * (1 - Math.max(0, Math.min(100, pct)) / 100);
    return `<svg viewBox="0 0 88 88" aria-hidden="true"><circle cx="44" cy="44" r="${r}" fill="none" stroke="var(--surface-2)" stroke-width="9"/>
      <circle cx="44" cy="44" r="${r}" fill="none" stroke="${warna || 'var(--success)'}" stroke-width="9" stroke-linecap="round" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}"/></svg>`;
  }
  A.ringSvg = ringSvg;

  function tampilRiwayat(rows, ym) {
    const ring = document.getElementById('rw-ring'), list = document.getElementById('rw-list');
    if (!ring || !list) return;
    const n = (s) => rows.filter((r) => s.includes(r.status)).length;
    const hadir = n(['Hadir']), telat = n(['Terlambat']), izin = n(['Izin', 'Sakit', 'Cuti']), alpa = n(['Alpa']);
    const menit = rows.reduce((s, r) => s + (r.terlambat || 0), 0);
    const hk = hariKerjaBulan(ym);
    const pct = hk ? Math.round(((hadir + telat) / hk) * 100) : 0;
    ring.innerHTML = `<div class="ring-wrap"><div class="ring">${ringSvg(pct)}<b>${pct}%</b></div>
        <div><h3 class="t-h3">Kehadiran bulan ini</h3><p class="t-body muted">${hadir + telat} dari ${hk} hari kerja${menit ? ` · terlambat total ${menit} mnt` : ''}</p></div></div>
      <div class="stat-mini"><div><b style="color:var(--success)">${hadir}</b><small>Hadir</small></div><div><b style="color:#D97706">${telat}</b><small>Terlambat</small></div>
        <div><b style="color:var(--info)">${izin}</b><small>Izin</small></div><div><b style="color:var(--danger)">${alpa}</b><small>Alpa</small></div></div>`;
    const urut = rows.slice().sort((a, b) => b.tanggal.localeCompare(a.tanggal));
    if (!urut.length) { list.innerHTML = A.kosong('calendar-x-2', 'Belum ada riwayat bulan ini', 'Riwayat absen akan muncul setelah Anda absen.'); return; }
    list.innerHTML = '<div class="list">' + urut.map((r) => {
      const t = A.tglHari(r.tanggal), ket = String(r.ket || '');
      const sub = r.masuk ? `Masuk – Pulang · ${r.jarakMasuk != null ? r.jarakMasuk + ' m · ' : ''}${A.durasi(r.durasi)}` : esc(ket.replace(/\s*\(IZ\w+\)/, '') || '—');
      return `<div class="list-item"><div class="date-box"><b>${t.d}</b><small>${t.hari}</small></div>
        <div class="meta"><b class="tnum">${r.masuk ? A.jam(r.masuk) + ' – ' + A.jam(r.pulang) : esc(r.status)}</b><small>${sub}${r.terlambat ? ' · telat ' + r.terlambat + ' mnt' : ''}</small></div>
        <div class="stack" style="gap:4px;align-items:flex-end">${A.pill(r.status)}${ket.includes('Lupa absen pulang') ? A.pill('Lupa absen pulang') : ''}${ket.includes('Mencurigakan') ? A.pill('Mencurigakan') : ''}</div></div>`;
    }).join('') + '</div>';
  }

  // =============================================================
  // IZIN — daftar pengajuan & sisa cuti
  // =============================================================
  let filterIzin = 'Semua';

  P.izin = {
    prefetch() { A.swr('izinSaya', 'izinSaya', {}, 60000).then((d) => { A.boot.izin = d; simpanBoot(); }).catch(() => {}); },
    render(main, ctx) {
      if (ctx.sub === 'baru') return renderFormIzin(main, ctx.params);
      main.innerHTML = `
        <div class="mobile-head"><h1>Pengajuan Izin</h1><a class="btn btn-primary btn-sm" href="#/izin/baru">${ic('plus', 'ic-sm')}Ajukan</a></div>
        <div class="stack-lg">
          <div class="row-between desk-only" id="izin-desk-actions"><h2 class="t-h1">Pengajuan Izin</h2><a class="btn btn-primary" href="#/izin/baru">${ic('plus', 'ic-sm')}Ajukan Izin</a></div>
          <div class="card" id="izin-quota"></div>
          <div class="chips" role="group" aria-label="Filter status">${['Semua', 'Menunggu', 'Disetujui', 'Ditolak'].map((f) =>
            `<button class="chip" data-f="${f}" aria-pressed="${f === filterIzin}">${f}</button>`).join('')}</div>
          <div class="stack" id="izin-list"></div>
        </div>
        <a class="fab" href="#/izin/baru" aria-label="Ajukan izin">${ic('plus')}</a>`;
      main.querySelector('.chips').addEventListener('click', (e) => {
        const b = e.target.closest('[data-f]'); if (!b) return;
        filterIzin = b.dataset.f;
        main.querySelectorAll('.chip').forEach((c) => c.setAttribute('aria-pressed', c.dataset.f === filterIzin));
        tampilIzin();
      });
      main.querySelector('#izin-list').addEventListener('click', aksiIzin);
      tampilIzin();
      A.swr('izinSaya', 'izinSaya', {}, 60000).then((d) => { A.boot.izin = d; simpanBoot(); if (A.isCurrent()) tampilIzin(); }).catch(() => {});
    },
    onBoot() { if (document.getElementById('izin-list')) tampilIzin(); }
  };

  function tampilIzin() {
    const q = document.getElementById('izin-quota'), l = document.getElementById('izin-list');
    if (!q || !l) return;
    const iz = A.boot.izin, sc = iz.sisaCuti;
    q.innerHTML = `<div class="row-between"><div><small class="t-cap">Sisa Cuti ${A.today().slice(0, 4)}</small>
      <div class="quota"><span class="big">${sc.sisa}</span><span class="t-body muted">dari ${sc.jatah} hari</span></div></div>
      <span class="loc-ic" style="background:var(--cuti-bg);color:var(--cuti-tx);width:44px;height:44px;border-radius:12px;display:flex;align-items:center;justify-content:center">${ic('tree-palm')}</span></div>
      <div class="bar" style="margin-top:10px"><i style="width:${sc.jatah ? (sc.sisa / sc.jatah) * 100 : 0}%"></i></div>`;
    const list = iz.list.filter((z) => filterIzin === 'Semua' || z.status === filterIzin);
    if (!list.length) { l.innerHTML = `<div class="card">${A.kosong('file-text', filterIzin === 'Semua' ? 'Belum ada pengajuan' : 'Tidak ada pengajuan ' + filterIzin.toLowerCase(), 'Ajukan izin, sakit, atau cuti dari tombol di atas.')}</div>`; return; }
    const adaTemplate = ((A.boot && A.boot.templateSurat) || []).length > 0;
    l.innerHTML = list.map((z) => `
      <article class="card izin-card" data-id="${esc(z.id)}">
        <div class="row-between"><div class="row" style="gap:8px"><b class="t-h3">${esc(z.jenis)}</b>${z.statusBukti === 'Bukti belum lengkap' ? A.pill('Bukti belum lengkap') : ''}</div>${A.pill(z.status)}</div>
        <div class="t-body tnum">${z.jenis === 'Izin Jam' ? `${A.tglPendek(z.mulai)} (${esc(z.jamMulai)}–${esc(z.jamSelesai)})` : `${A.rentang(z.mulai, z.selesai)} (${z.hari} hari)`}</div>
        <p class="alasan">${esc(z.alasan)}</p>
        ${z.lampiran ? `<a class="attach" href="${esc(z.lampiran)}" target="_blank" rel="noopener">${ic('paperclip', 'ic-sm')}Lihat lampiran</a>` : ''}
        ${z.catatan ? `<div class="catatan"><b>Catatan ${esc(z.diprosesOleh || 'Atasan')}:</b> ${esc(z.catatan)}</div>` : ''}
        ${z.status !== 'Dibatalkan' ? `<div class="row wrap" style="justify-content:flex-end;gap:8px">
          ${['Belum', 'Bukti belum lengkap'].includes(z.statusBukti) && z.status !== 'Ditolak' ? `<button class="btn btn-secondary btn-sm" data-a="bukti">${ic('upload-cloud', 'ic-sm')}Unggah bukti</button>` : ''}
          ${adaTemplate ? `<button class="btn btn-secondary btn-sm" data-a="surat">${ic('printer', 'ic-sm')}Surat</button>` : ''}
          ${z.status === 'Menunggu' ? '<button class="btn btn-outline-danger btn-sm" data-a="batal">Batalkan</button>' : ''}</div>` : ''}
      </article>`).join('');
  }

  async function aksiIzin(e) {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const id = b.closest('[data-id]').dataset.id;
    const z = A.boot.izin.list.find((x) => x.id === id);
    if (b.dataset.a === 'surat') return A.surat.buka(z, dataSaya(z));
    if (b.dataset.a === 'batal') {
      const ok = await A.confirm({ title: 'Batalkan pengajuan?', message: `${esc(z.jenis)} ${A.rentang(z.mulai, z.selesai)} akan dibatalkan.`, ok: 'Batalkan', danger: true });
      if (!ok) return;
      // Optimistis: ubah status langsung, kembalikan bila gagal
      const lama = z.status; z.status = 'Dibatalkan'; tampilIzin();
      try { const d = await A.call('izinBatal', { id }); A.boot.izin.sisaCuti = d.sisaCuti; simpanBoot(); tampilIzin(); A.toast('Pengajuan dibatalkan.', 'success'); A.invalidate('izinSaya'); }
      catch (err) { z.status = lama; tampilIzin(); A.err(err); }
    }
    if (b.dataset.a === 'bukti') {
      const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*,application/pdf';
      inp.onchange = async () => {
        const f = inp.files[0]; if (!f) return;
        A.busy(b, true);
        try {
          const lamp = await siapkanLampiran(f);
          const d = await A.call('izinUnggahBukti', { id, lampiran: lamp });
          Object.assign(z, d.izin); simpanBoot(); tampilIzin(); A.toast('Surat berhasil diunggah.', 'success');
        } catch (err) { A.busy(b, false); A.err(err); }
      };
      inp.click();
    }
  }

  /** Lengkapi data surat dari profil sendiri (untuk pengajuan milik pengguna). */
  function dataSaya(z) {
    const me = A.me || {}, at = (A.boot && A.boot.atasan) || {};
    return {
      nama: z.nama || me.nama, jabatan: z.jabatan || me.jabatan, idKaryawan: z.idKaryawan || me.id,
      atasan: z.atasan || at.nama || '', atasanJabatan: z.atasanJabatan || at.jabatan || '',
      cuti: z.cuti || (z.jenis === 'Cuti' ? A.boot.izin.sisaCuti : null)
    };
  }

  async function siapkanLampiran(file) {
    if (file.type === 'application/pdf') {
      if (file.size > 2 * 1024 * 1024) throw new Error('Ukuran PDF maksimal 2 MB.');
      return { nama: file.name, dataUrl: await A.bacaDataUrl(file) };
    }
    if (!/^image\//.test(file.type)) throw new Error('Lampiran harus gambar (JPG/PNG) atau PDF.');
    let data = await A.kompresGambar(file, 1600, 0.75);
    if (A.ukuranDataUrl(data) > 2 * 1024 * 1024) data = await A.kompresGambar(file, 1200, 0.6);
    return { nama: file.name.replace(/\.\w+$/, '') + '.jpg', dataUrl: data };
  }

  // ---------------- Form ajukan izin ----------------
  const INFO_JENIS = {
    'Sakit': 'Ajukan paling lambat pukul 10:00 hari itu (maks. 1 hari setelahnya). Lebih dari 1 hari wajib surat dokter (boleh disusul maks. 2 hari).',
    'Izin': 'Izin keperluan pribadi diajukan paling lambat H-1, atau hari itu untuk keadaan darurat.',
    'Cuti': 'Cuti tahunan diajukan paling lambat H-3 dan memotong jatah cuti.',
    'Izin Jam': 'Untuk datang terlambat atau pulang cepat. Diajukan sebelum atau pada hari itu.'
  };

  function hitungHariKerja(a, b) {
    if (!a || !b || b < a) return 0;
    const hk = String(A.boot.pengaturan.HariKerja || '1,2,3,4,5').split(',').map(Number);
    const libur = new Set((A.boot.libur || []).map((l) => l.tanggal));
    let d = a, n = 0, g = 0;
    while (d <= b && g++ < 400) { if (hk.includes(A.dow(d)) && !libur.has(d)) n++; d = A.addDays(d, 1); }
    return n;
  }

  function renderFormIzin(main, params) {
    const today = A.today();
    const st = { jenis: params.jenis || 'Sakit', lampiran: null };
    const adaTpl = ((A.boot && A.boot.templateSurat) || []).length > 0;
    main.innerHTML = `
      <div class="mobile-head"><a class="btn-icon" href="#/izin" aria-label="Kembali">${ic('chevron-left')}</a><h1>Ajukan Izin</h1></div>
      <div class="izin-layout">
      <form class="card card-pad-lg stack-lg" id="f-izin" novalidate>
        <div class="field"><span class="field-label">Jenis Izin</span>
          <div class="seg" role="group" aria-label="Jenis izin">${['Sakit', 'Izin', 'Cuti', 'Izin Jam'].map((j) => `<button type="button" data-j="${j}" aria-pressed="${j === st.jenis}">${j}</button>`).join('')}</div></div>
        <div class="alert alert-info" id="fi-info">${ic('info')}<span></span></div>
        <div class="form-grid form-grid-2" id="fi-tgl">
          <label class="field"><span id="lbl-mulai">Tanggal Mulai</span><input type="date" id="fi-mulai" value="${today}" required></label>
          <label class="field" id="wrap-selesai"><span>Tanggal Selesai</span><input type="date" id="fi-selesai" value="${today}" required></label>
          <label class="field" id="wrap-jm" hidden><span>Jam Mulai</span><input type="time" id="fi-jm" value="08:00"></label>
          <label class="field" id="wrap-js" hidden><span>Jam Selesai</span><input type="time" id="fi-js" value="10:00"></label>
        </div>
        <div class="row t-body" id="fi-total" style="color:var(--primary);font-weight:600">${ic('calendar', 'ic-sm')}<span></span></div>
        <label class="field" id="fl-alasan"><span>Alasan</span><textarea id="fi-alasan" rows="4" maxlength="500" placeholder="Tuliskan alasan dengan jelas (min. 10 karakter)"></textarea>
          <small class="row-between"><span class="field-err" id="err-alasan"></span><span id="cnt-alasan" class="tnum">0/500</span></small></label>
        <div class="field"><span class="field-label">Lampiran <span class="muted" style="font-weight:400">(opsional)</span></span>
          <label class="drop" id="fi-drop">${ic('upload-cloud', 'ic-lg')}<span>Unggah surat dokter / bukti (maks. 2 MB)</span><small id="fi-hint-bukti"></small>
            <input type="file" id="fi-file" accept="image/*,application/pdf" hidden></label>
          <div id="fi-file-chip"></div></div>
        <div class="alert alert-danger" id="fi-err" hidden></div>
        <div class="row" style="justify-content:flex-end;gap:12px">
          <a class="btn btn-secondary" href="#/izin">Batal</a><button class="btn btn-primary" id="fi-kirim" type="submit">Kirim Pengajuan</button></div>
      </form>
      ${adaTpl ? `<details class="card surat-live" id="fi-surat" ${window.matchMedia('(min-width: 1100px)').matches ? 'open' : ''}>
        <summary class="row-between"><span class="row" style="gap:8px">${ic('file-text', 'ic-sm')}<b>Pratinjau surat</b></span><small class="muted">berubah otomatis saat Anda mengisi</small></summary>
        <div class="stack" style="margin-top:12px">${A.surat.bingkaiHtml('')}
          <button type="button" class="btn btn-secondary btn-sm" id="fi-cetak" style="align-self:flex-end">${ic('printer', 'ic-sm')}Cetak / PDF</button></div>
      </details>` : ''}
      </div>`;
    const $ = (s) => main.querySelector(s);
    const mulai = $('#fi-mulai'), selesai = $('#fi-selesai');
    function sync() {
      const j = st.jenis, jamMode = j === 'Izin Jam';
      main.querySelectorAll('[data-j]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.j === j));
      $('#fi-info span').textContent = INFO_JENIS[j];
      $('#wrap-selesai').hidden = jamMode; $('#wrap-jm').hidden = !jamMode; $('#wrap-js').hidden = !jamMode;
      $('#lbl-mulai').textContent = jamMode ? 'Tanggal' : 'Tanggal Mulai';
      const minTgl = j === 'Sakit' ? A.addDays(today, -1) : j === 'Cuti' ? A.addDays(today, 3) : today;
      mulai.min = minTgl; if (mulai.value < minTgl) mulai.value = minTgl;
      selesai.min = mulai.value; if (selesai.value < mulai.value) selesai.value = mulai.value;
      const n = jamMode ? 0 : hitungHariKerja(mulai.value, selesai.value);
      $('#fi-total').hidden = jamMode;
      $('#fi-total span').textContent = `Total: ${n} hari kerja · hari libur & akhir pekan tidak dihitung` + (j === 'Cuti' ? ` · sisa cuti ${A.boot.izin.sisaCuti.sisa} hari` : '');
      $('#fi-hint-bukti').textContent = j === 'Sakit' && n > 1 ? 'Wajib untuk sakit lebih dari 1 hari (boleh disusul maks. 2 hari)' : '';
      st.hari = n; pratinjau();
      return n;
    }
    // Live preview surat dari template Admin (dirender di browser, tanpa server)
    let atur = null;
    const izinDraf = () => {
      const jam = st.jenis === 'Izin Jam';
      const z = { jenis: st.jenis, mulai: mulai.value, selesai: jam ? mulai.value : selesai.value, hari: jam ? 0 : st.hari,
        jamMulai: $('#fi-jm').value, jamSelesai: $('#fi-js').value, alasan: $('#fi-alasan').value.trim(), status: 'Menunggu', diajukan: A.today() };
      return Object.assign(z, dataSaya(z));
    };
    const tplDraf = () => A.surat.pilihan(st.jenis)[0];
    const pratinjau = A.debounce(() => {
      const box = $('#fi-surat'); if (!box) return;
      const t = tplDraf(); const kertas = box.querySelector('.kertas');
      kertas.innerHTML = t ? A.surat.render(t.isi, A.surat.data(izinDraf())) : '<p class="muted">Belum ada template untuk jenis ini.</p>';
      if (!atur) atur = A.surat.pasangSkala(box.querySelector('.kertas-bingkai')); else atur();
    }, 120);
    if (adaTpl) {
      ['input', 'change'].forEach((ev) => $('#f-izin').addEventListener(ev, pratinjau));
      $('#fi-surat').addEventListener('toggle', () => { atur = null; pratinjau(); });
      $('#fi-cetak').addEventListener('click', () => { const t = tplDraf(); if (t) A.surat.cetak(A.surat.render(t.isi, A.surat.data(izinDraf())), 'Surat ' + st.jenis); });
    }
    main.querySelector('.seg').addEventListener('click', (e) => { const b = e.target.closest('[data-j]'); if (b) { st.jenis = b.dataset.j; sync(); } });
    mulai.addEventListener('change', sync); selesai.addEventListener('change', sync);
    const al = $('#fi-alasan');
    al.addEventListener('input', () => { $('#cnt-alasan').textContent = al.value.length + '/500'; if (al.value.trim().length >= 10) { $('#fl-alasan').classList.remove('invalid'); $('#err-alasan').textContent = ''; } });
    $('#fi-file').addEventListener('change', async (e) => {
      const f = e.target.files[0]; if (!f) return;
      const chip = $('#fi-file-chip');
      chip.innerHTML = `<div class="file-chip"><span class="spinner"></span><span class="grow">Menyiapkan ${esc(f.name)}…</span></div>`;
      try {
        st.lampiran = await siapkanLampiran(f);
        chip.innerHTML = `<div class="file-chip">${ic(f.type === 'application/pdf' ? 'file-text' : 'file-image')}<span class="grow" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(st.lampiran.nama)}</span>
          <small class="muted tnum">${A.formatUkuran(A.ukuranDataUrl(st.lampiran.dataUrl))}</small><button type="button" class="btn-icon" id="fi-rm" aria-label="Hapus lampiran">${ic('x')}</button></div>`;
        $('#fi-rm').addEventListener('click', () => { st.lampiran = null; chip.innerHTML = ''; $('#fi-file').value = ''; });
      } catch (err) { st.lampiran = null; chip.innerHTML = ''; A.err(err); }
    });
    sync();
    $('#f-izin').addEventListener('submit', async (e) => {
      e.preventDefault();
      const errBox = $('#fi-err'); errBox.hidden = true;
      const n = sync();
      if (al.value.trim().length < 10) { $('#fl-alasan').classList.add('invalid'); $('#err-alasan').textContent = 'Alasan wajib diisi minimal 10 karakter.'; al.focus(); return; }
      if (st.jenis !== 'Izin Jam' && n === 0) { errBox.hidden = false; errBox.innerHTML = ic('alert-circle') + '<span>Rentang tanggal hanya berisi hari libur/akhir pekan.</span>'; return; }
      if (st.jenis === 'Izin Jam' && $('#fi-js').value <= $('#fi-jm').value) { errBox.hidden = false; errBox.innerHTML = ic('alert-circle') + '<span>Jam selesai harus setelah jam mulai.</span>'; return; }
      if (st.jenis === 'Cuti' && n > A.boot.izin.sisaCuti.sisa) { errBox.hidden = false; errBox.innerHTML = ic('alert-circle') + `<span>Jatah cuti tidak cukup (sisa ${A.boot.izin.sisaCuti.sisa} hari).</span>`; return; }
      const btn = $('#fi-kirim');
      A.busy(btn, true, st.lampiran ? 'Mengunggah…' : 'Mengirim…');
      try {
        const d = await A.call('izinAjukan', {
          jenis: st.jenis, mulai: mulai.value, selesai: st.jenis === 'Izin Jam' ? mulai.value : selesai.value,
          jamMulai: $('#fi-jm').value, jamSelesai: $('#fi-js').value, alasan: al.value.trim(), lampiran: st.lampiran
        });
        A.boot.izin.list.unshift(d.izin); A.boot.izin.sisaCuti = d.sisaCuti;
        if (A.isPenyetuju()) A.invalidate('izinTim');
        simpanBoot();
        filterIzin = 'Semua';
        A.toast('Pengajuan terkirim. Menunggu persetujuan atasan.', 'success');
        A.go('#/izin');
      } catch (err) {
        A.busy(btn, false);
        errBox.hidden = false; errBox.innerHTML = ic('alert-circle') + '<span>' + esc(err.message) + '</span>';
      }
    });
  }

  // =============================================================
  // PROFIL
  // =============================================================
  P.profil = {
    narrow: true,
    render(main) {
      const me = A.boot.me, dark = document.documentElement.dataset.theme === 'dark';
      main.innerHTML = `
        <div class="mobile-head"><h1>Profil Saya</h1></div>
        <div class="stack-lg">
          <div class="card" style="text-align:center;padding:24px">
            <span class="avatar avatar-lg">${esc(A.inisial(me.nama))}</span>
            <h2 class="t-h2" style="margin-top:12px">${esc(me.nama)}</h2>
            <p class="t-body muted tnum">ID ${esc(me.id)}${me.jabatan ? ' · ' + esc(me.jabatan) : ''}</p>
            <div style="margin-top:8px">${A.pill(me.peran)}</div>
          </div>
          <div class="card"><div class="info-list">
            ${row('mail', 'Email', me.email || '—')}
            ${row('phone', 'No. WA', me.noWA || '—')}
            ${row('clock', 'Shift', `${me.shift} ${me.jamMasuk}–${me.jamPulang}`)}
            ${row('user-check', 'Atasan', me.atasan || '—')}
            <div class="info-row">${ic('smartphone')}<div class="grow"><span class="lbl">Perangkat terdaftar</span>
              <span class="val">${me.perangkat === 'Terdaftar' ? esc(me.namaPerangkat || 'HP terdaftar') + (me.perangkatSejak ? ` <small class="muted">(sejak ${A.tglPendek(me.perangkatSejak.slice(0, 10))})</small>` : '') : 'Belum terdaftar'}</span></div>
              ${A.pill(me.perangkat)}</div>
          </div></div>
          <div class="card"><div class="info-list">
            <div class="info-row">${ic('moon')}<div class="grow"><span class="val">Mode Gelap</span></div>
              <label class="switch"><input type="checkbox" id="sw-dark" ${dark ? 'checked' : ''} aria-label="Mode gelap"><span></span></label></div>
            <button class="info-row" id="btn-pin">${ic('key-round')}<span class="val grow">Ganti PIN</span>${ic('chevron-right', 'ic-sm muted')}</button>
            <button class="info-row" id="btn-about">${ic('info')}<span class="val grow">Tentang Aplikasi</span>${ic('chevron-right', 'ic-sm muted')}</button>
            <button class="info-row" data-act="logout" style="color:var(--danger)">${ic('log-out')}<span class="val grow">Keluar</span></button>
          </div></div>
        </div>`;
      main.querySelector('#sw-dark').addEventListener('change', (e) => A.setTema(e.target.checked ? 'dark' : 'light'));
      main.querySelector('#btn-pin').addEventListener('click', () => {
        const s = A.sheet({ title: 'Ganti PIN', body: P._formPin({ tombol: 'Simpan PIN' }) });
        P._bindFormPin(s, () => { s.close(); A.toast('PIN berhasil diganti.', 'success'); });
      });
      main.querySelector('#btn-about').addEventListener('click', () => A.sheet({
        title: 'Tentang Aplikasi',
        body: `<div class="stack"><p class="t-body"><b>Absensi Karyawan</b> — absen masuk/pulang berbasis GPS radius kantor, akun terkunci ke satu HP, pengajuan izin online, dan rekap otomatis.</p>
          <p class="t-cap">${esc(A.boot.pengaturan.NamaPerusahaan || '')} · Lokasi: ${esc(A.boot.lokasi.nama || '')} (radius ${A.boot.lokasi.radius} m)</p>
          <p class="t-cap">Data disimpan di Google Sheets milik perusahaan. Lokasi hanya dibaca saat Anda membuka halaman absen.</p></div>`
      }));
    }
  };
  const row = (icon, lbl, val) => `<div class="info-row">${ic(icon)}<div class="grow"><span class="lbl">${lbl}</span><span class="val">${esc(val)}</span></div></div>`;

  // ---------------- Form PIN (dipakai Profil & ganti PIN wajib) ----------------
  P._formPin = (o) => `
    <form class="stack-lg" id="f-pin" novalidate>
      <label class="field"><span>PIN Lama</span><input type="password" inputmode="numeric" maxlength="6" id="pin-lama" autocomplete="current-password" value="${esc(o.pinLama || '')}" placeholder="6 digit"></label>
      <label class="field"><span>PIN Baru</span><input type="password" inputmode="numeric" maxlength="6" id="pin-baru" autocomplete="new-password" placeholder="6 digit angka"></label>
      <label class="field"><span>Ulangi PIN Baru</span><input type="password" inputmode="numeric" maxlength="6" id="pin-ulang" autocomplete="new-password" placeholder="Ketik ulang PIN baru">
        <small id="pin-match"></small></label>
      <div class="alert alert-danger" id="pin-err" hidden></div>
      <button class="btn btn-primary btn-block" type="submit" id="pin-btn">${esc(o.tombol)}</button>
    </form>`;
  P._bindFormPin = (root, onOk) => {
    const $ = (s) => root.querySelector(s);
    ['#pin-lama', '#pin-baru', '#pin-ulang'].forEach((s) => $(s).addEventListener('input', (e) => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6); cek(); }));
    function cek() {
      const b = $('#pin-baru').value, u = $('#pin-ulang').value, m = $('#pin-match');
      if (!u) { m.innerHTML = ''; return false; }
      const ok = b === u && b.length === 6;
      m.innerHTML = ok ? `<span style="color:var(--success)" class="row">${ic('check-circle-2', 'ic-sm')}PIN cocok</span>` : `<span class="row field-err">${ic('alert-circle', 'ic-sm')}PIN tidak sama</span>`;
      return ok;
    }
    $('#f-pin').addEventListener('submit', async (e) => {
      e.preventDefault();
      const err = $('#pin-err'); err.hidden = true;
      const lama = $('#pin-lama').value, baru = $('#pin-baru').value;
      const tampilErr = (m) => { err.hidden = false; err.innerHTML = ic('alert-circle') + '<span>' + esc(m) + '</span>'; };
      if (!/^\d{6}$/.test(lama)) return tampilErr('PIN lama harus 6 digit.');
      if (!/^\d{6}$/.test(baru)) return tampilErr('PIN baru harus 6 digit angka.');
      if (!cek()) return tampilErr('Ulangi PIN baru dengan benar.');
      if (/^(\d)\1{5}$/.test(baru) || baru === '123456' || baru === '654321') return tampilErr('PIN terlalu mudah ditebak. Pilih kombinasi lain.');
      const btn = $('#pin-btn');
      A.busy(btn, true, 'Menyimpan…');
      try { const d = await A.call('gantiPin', { lama, baru }); A.setToken(d.token); onOk(); }
      catch (x) { A.busy(btn, false); tampilErr(x.message); }
    });
  };
})();
