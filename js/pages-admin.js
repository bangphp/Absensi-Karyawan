/* =============================================================
 * pages-admin.js — Dashboard, Persetujuan Izin, Rekap & Laporan,
 * Karyawan, Lokasi & Shift, Hari Libur, Pengaturan, Log Aktivitas
 * ============================================================= */
(function () {
  'use strict';
  const A = window.A;
  const { esc, ic } = A;
  const P = (A.pages = A.pages || {});

  const head = (judul, sub, kanan) => `
    <div class="mobile-head"><h1>${esc(judul)}</h1>${kanan || ''}</div>
    <div class="page-head desk-only"><div><h2 class="t-h1">${esc(judul)}</h2>${sub ? `<p class="sub">${sub}</p>` : ''}</div><div class="row">${kanan || ''}</div></div>`;

  // =============================================================
  // DASHBOARD
  // =============================================================
  const dash = { filter: 'Semua', cari: '', charts: {}, poll: null };

  P.dashboard = {
    prefetch() { A.swr('dashboard', 'dashboard', {}, 30000).catch(() => {}); },
    render(main) {
      dash.charts = {};
      main.innerHTML = `
        <div class="mobile-head"><h1>Dashboard</h1><button class="btn-icon" data-refresh aria-label="Muat ulang">${ic('refresh-cw')}</button></div>
        <div class="page-head desk-only"><div><h2 class="t-h1">Dashboard Kehadiran</h2><p class="sub" id="d-sub">${A.tglPanjang(A.today())}</p></div>
          <button class="btn btn-secondary" data-refresh>${ic('refresh-cw', 'ic-sm')}Muat ulang</button></div>
        <p class="t-cap mob-only" id="d-sub-m" style="margin:-8px 0 12px">${A.tglPendek(A.today())}</p>
        <div id="d-body">${A.skeleton(1)}<div class="grid grid-2 grid-4" style="margin-top:12px">${'<div class="skel" style="height:120px"></div>'.repeat(4)}</div></div>`;
      main.querySelectorAll('[data-refresh]').forEach((b) => b.addEventListener('click', () => muatDash(true, b)));
      const c = A.get('dashboard');
      if (c) tampilDash(c);
      muatDash(false);
      startPoll();
    },
    leave() { clearInterval(dash.poll); dash.poll = null; },
    onVisible() { muatDash(false); }
  };

  function startPoll() {
    clearInterval(dash.poll);
    // Polling adaptif: 30 detik hanya saat tab terlihat (hemat kuota eksekusi GAS)
    dash.poll = setInterval(() => { if (document.visibilityState === 'visible') muatDash(false); }, 30000);
  }

  function muatDash(paksa, btn) {
    if (btn) A.busy(btn, true);
    const p = paksa ? A.read('dashboard', { paksa: true }).then((d) => { A.put('dashboard', d); return d; }) : A.swr('dashboard', 'dashboard', {}, 25000);
    p.then((d) => {
      if (A.isCurrent() && document.getElementById('d-body')) tampilDash(d);
      if (A.boot && A.boot.izinMenunggu !== d.izinMenunggu) { A.boot.izinMenunggu = d.izinMenunggu; A.updateBadges(); }
    }).catch(A.err).finally(() => btn && A.busy(btn, false));
    // revalidasi latar → render ulang saat data baru tiba
    if (!paksa && !A.isLoading('dashboard') && A.age('dashboard') >= 25000) A.refresh('dashboard', 'dashboard').then((d) => A.isCurrent() && document.getElementById('d-body') && tampilDash(d)).catch(() => {});
  }

  function tampilDash(d) {
    const body = document.getElementById('d-body');
    if (!body) return;
    const sub = document.getElementById('d-sub');
    if (sub) sub.textContent = `${A.tglPanjang(d.today)} · Terakhir diperbarui ${d.diperbarui}`;
    const k = d.kartu, tot = k.total || 0;
    const kpi = (cls, icon, val, lbl) => `<article class="card kpi ${cls}"><div class="kpi-top"><span class="kpi-ic">${ic(icon)}</span><small class="t-cap">dari ${tot} karyawan</small></div>
      <div class="val">${val}</div><div class="lbl">${lbl}</div><div class="bar"><i style="width:${tot ? (val / tot) * 100 : 0}%"></i></div></article>`;
    const firstRender = !body.querySelector('#d-kpi');
    if (firstRender) {
      body.innerHTML = `
        <div class="grid grid-2 grid-4" id="d-kpi"></div>
        <div id="d-alerts" class="stack" style="margin-top:16px"></div>
        <div class="grid grid-dash" style="margin-top:16px">
          <article class="card"><div class="card-head"><h3>Tren Kehadiran 30 Hari</h3></div><div class="chart-box"><canvas id="ch-tren" aria-label="Grafik tren kehadiran 30 hari"></canvas></div></article>
          <article class="card"><div class="card-head"><h3>Komposisi Status Bulan Ini</h3></div><div class="chart-box sm"><canvas id="ch-komp" aria-label="Grafik komposisi status"></canvas></div><div id="d-komp-leg" class="t-cap" style="margin-top:8px"></div></article>
        </div>
        <div class="grid grid-dash" style="margin-top:16px">
          <article class="card"><div class="card-head"><h3>Kehadiran Hari Ini</h3></div>
            <div class="toolbar"><div class="chips" id="d-chips">${['Semua', 'Belum Absen', 'Terlambat', 'Izin/Sakit'].map((f) => `<button class="chip" data-f="${f}" aria-pressed="${f === dash.filter}">${f}</button>`).join('')}</div>
              <div class="search">${ic('search')}<input id="d-cari" placeholder="Cari nama…" value="${esc(dash.cari)}" aria-label="Cari karyawan"></div></div>
            <div id="d-tabel"></div></article>
          <article class="card"><div class="card-head"><h3>5 Paling Sering Terlambat</h3><small class="t-cap">bulan ini</small></div><div id="d-top"></div></article>
        </div>`;
      body.querySelector('#d-chips').addEventListener('click', (e) => {
        const b = e.target.closest('[data-f]'); if (!b) return;
        dash.filter = b.dataset.f;
        body.querySelectorAll('#d-chips .chip').forEach((c) => c.setAttribute('aria-pressed', c.dataset.f === dash.filter));
        tabelHariIni(A.get('dashboard'));
      });
      body.querySelector('#d-cari').addEventListener('input', A.debounce((e) => { dash.cari = e.target.value; tabelHariIni(A.get('dashboard')); }, 120));
    }
    body.querySelector('#d-kpi').innerHTML = kpi('hadir', 'user-check', k.hadir, 'Hadir') + kpi('terlambat', 'clock-alert', k.terlambat, 'Terlambat') +
      kpi('izin', 'file-text', k.izin, 'Izin/Sakit') + kpi('belum', 'user-minus', k.belum + (k.alpa || 0), d.kerja ? 'Belum Absen' : 'Libur');

    const al = [];
    if (!d.kerja) al.push(`<div class="alert alert-info">${ic('calendar-heart')}<span>Hari ini libur: <b>${esc(d.alasanLibur)}</b></span></div>`);
    if (d.izinMenunggu) al.push(`<a class="banner-link" href="#/persetujuan">${ic('bell-ring')}<span class="grow">${d.izinMenunggu} pengajuan izin menunggu persetujuan${d.izinEskalasi ? ` · ${d.izinEskalasi} lewat 24 jam` : ''}</span><span>Tinjau →</span></a>`);
    if (d.peringatan && d.peringatan.length) {
      al.push(`<details class="card" style="padding:12px 16px"><summary class="row" style="cursor:pointer;color:var(--danger);font-weight:600">${ic('shield-alert')}${d.peringatan.length} upaya absen ditolak hari ini</summary>
        <div class="list" style="margin-top:8px">${d.peringatan.map((w) => `<div class="list-item"><span class="tnum t-cap" style="width:44px">${esc(w.jam)}</span><div class="meta"><b>${esc(w.nama)}</b><small>${esc(w.pesan)}</small></div></div>`).join('')}</div></details>`);
    }
    if (d.buktiKurang && d.buktiKurang.length) al.push(`<div class="alert alert-warn">${ic('file-warning')}<span><b>Bukti belum lengkap:</b> ${d.buktiKurang.map((b) => esc(b.nama) + ' (sakit ' + A.tglPendek(b.mulai) + ')').join(', ')}</span></div>`);
    body.querySelector('#d-alerts').innerHTML = al.join('');
    body.querySelector('#d-alerts').hidden = !al.length;

    tabelHariIni(d);
    const maxT = Math.max(1, ...d.topTerlambat.map((t) => t.menit));
    body.querySelector('#d-top').innerHTML = d.topTerlambat.length ? `<div class="top-late">${d.topTerlambat.map((t) => `<div class="r"><span>${esc(t.nama)}</span><b class="tnum">${t.menit} mnt <small class="muted">(${t.kali}x)</small></b><div class="bar"><i style="width:${(t.menit / maxT) * 100}%"></i></div></div>`).join('')}</div>`
      : A.kosong('smile', 'Belum ada keterlambatan', 'Bagus! Tidak ada yang terlambat bulan ini.');
    const ko = d.komposisi, kt = ko.hadir + ko.terlambat + ko.izin + ko.alpa;
    body.querySelector('#d-komp-leg').innerHTML = `Total ${kt} catatan · Hadir ${ko.hadir} · Terlambat ${ko.terlambat} · Izin/Sakit ${ko.izin} · Alpa ${ko.alpa}`;
    grafikDash(d);
  }

  function tabelHariIni(d) {
    const el = document.getElementById('d-tabel');
    if (!el || !d) return;
    const q = dash.cari.trim().toLowerCase();
    const list = d.daftar.filter((r) => {
      if (dash.filter === 'Belum Absen' && !['Belum Absen', 'Menunggu', 'Alpa'].includes(r.status)) return false;
      if (dash.filter === 'Terlambat' && r.status !== 'Terlambat') return false;
      if (dash.filter === 'Izin/Sakit' && !['Izin', 'Sakit', 'Cuti'].includes(r.status)) return false;
      return !q || r.nama.toLowerCase().includes(q) || String(r.id).toLowerCase().includes(q);
    });
    if (!list.length) { el.innerHTML = A.kosong('users', d.daftar.length ? 'Tidak ada yang cocok' : 'Belum ada karyawan', d.daftar.length ? 'Ubah filter atau kata pencarian.' : 'Tambahkan karyawan di menu Karyawan.'); return; }
    const pills = (r) => (r.mencurigakan ? A.pill('Mencurigakan') + ' ' : '') + A.pill(r.status === 'Menunggu' ? 'Belum Absen' : r.status) + (r.status === 'Menunggu' ? ' ' + A.pill('Menunggu') : '');
    if (window.innerWidth < 1024) {
      el.innerHTML = '<div class="list">' + list.map((r) => `<div class="list-item"><span class="avatar">${esc(A.inisial(r.nama))}</span>
        <div class="meta"><b>${esc(r.nama)}</b><small class="tnum">${r.masuk ? `Masuk ${A.jam(r.masuk)} · ${r.jarak != null ? r.jarak + ' m' : ''}${r.akurasi != null ? ' · ±' + r.akurasi + ' m' : ''}` : esc(r.jabatan || '—')}</small></div>
        <div class="stack" style="gap:4px;align-items:flex-end">${pills(r)}</div></div>`).join('') + '</div>';
      return;
    }
    el.innerHTML = `<div class="table-wrap"><table class="tbl"><thead><tr><th>Nama</th><th>Jam Masuk</th><th class="r">Jarak</th><th class="r">Akurasi</th><th>Jam Pulang</th><th>Status</th></tr></thead><tbody>
      ${list.map((r) => `<tr><td><div class="who"><span class="avatar">${esc(A.inisial(r.nama))}</span><div><b>${esc(r.nama)}</b><small>${esc(r.jabatan || r.id)}</small></div></div></td>
        <td class="tnum">${A.jam(r.masuk)}${r.terlambat ? ` <small class="muted">+${r.terlambat}m</small>` : ''}</td><td class="r">${r.jarak != null ? r.jarak + ' m' : '—'}</td><td class="r">${r.akurasi != null ? '±' + r.akurasi + ' m' : '—'}</td>
        <td class="tnum">${A.jam(r.pulang)}</td><td>${pills(r)}</td></tr>`).join('')}</tbody></table></div>`;
  }

  function grafikDash(d) {
    A.muatChart().then((Chart) => {
      if (!A.isCurrent()) return;
      const w = A.warnaChart();
      const trenEl = document.getElementById('ch-tren'), kompEl = document.getElementById('ch-komp');
      if (!trenEl || !kompEl) return;
      const labels = d.tren.map((t) => +t.tanggal.slice(8)), ds = (k) => d.tren.map((t) => t[k]);
      const datasets = [['Hadir', 'hadir'], ['Terlambat', 'terlambat'], ['Izin', 'izin'], ['Alpa', 'alpa']].map(([l, k]) => ({ label: l, data: ds(k), backgroundColor: w[k], borderRadius: 3, maxBarThickness: 18 }));
      // Perbarui grafik yang ada (tanpa destroy) agar tidak berkedip saat polling
      if (dash.charts.tren && dash.charts.tren.canvas === trenEl) {
        dash.charts.tren.data.labels = labels; dash.charts.tren.data.datasets.forEach((x, i) => { x.data = datasets[i].data; });
        dash.charts.tren.update('none');
      } else {
        dash.charts.tren = new Chart(trenEl, {
          type: 'bar', data: { labels, datasets },
          options: { responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false },
            scales: { x: { stacked: true, grid: { display: false }, ticks: { color: w.teks } }, y: { stacked: true, beginAtZero: true, ticks: { precision: 0, color: w.teks }, grid: { color: w.grid } } },
            plugins: { legend: { position: 'bottom', labels: { color: w.teks } }, tooltip: { callbacks: { title: (it) => A.tglPendek(d.tren[it[0].dataIndex].tanggal) } } } }
        });
      }
      const ko = d.komposisi, kd = [ko.hadir, ko.terlambat, ko.izin, ko.alpa];
      if (dash.charts.komp && dash.charts.komp.canvas === kompEl) { dash.charts.komp.data.datasets[0].data = kd; dash.charts.komp.update('none'); }
      else {
        dash.charts.komp = new Chart(kompEl, {
          type: 'doughnut',
          data: { labels: ['Hadir', 'Terlambat', 'Izin/Sakit', 'Alpa'], datasets: [{ data: kd, backgroundColor: [w.hadir, w.terlambat, w.izin, w.alpa], borderWidth: 0 }] },
          options: { responsive: true, maintainAspectRatio: false, cutout: '68%', plugins: { legend: { position: 'bottom', labels: { color: w.teks } } } }
        });
      }
    }).catch(() => {});
  }

  // =============================================================
  // PERSETUJUAN IZIN
  // =============================================================
  const apv = { tab: 'menunggu', pilih: null };

  P.persetujuan = {
    prefetch() { A.swr('izinTim', 'izinTim', {}, 30000).catch(() => {}); },
    render(main) {
      main.innerHTML = head('Persetujuan Izin', 'Tinjau pengajuan izin, sakit, dan cuti tim') + `
        <div class="tabs" role="tablist" id="ap-tabs"></div>
        <div class="grid grid-split"><div id="ap-list" class="approve-list">${A.skeleton(3)}</div><div id="ap-detail" class="desk-only"></div></div>`;
      main.querySelector('#ap-tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) { apv.tab = b.dataset.tab; apv.pilih = null; tampilApv(); } });
      main.querySelector('#ap-list').addEventListener('click', (e) => { const b = e.target.closest('[data-id]'); if (b) pilihIzin(b.dataset.id); });
      const c = A.get('izinTim');
      if (c) tampilApv();
      A.swr('izinTim', 'izinTim', {}, 20000).then(() => A.isCurrent() && tampilApv()).catch(A.err);
      if (A.age('izinTim') >= 20000 && c) A.refresh('izinTim', 'izinTim').then(() => A.isCurrent() && tampilApv()).catch(() => {});
    }
  };

  function tampilApv() {
    const d = A.get('izinTim'); if (!d) return;
    const tabs = document.getElementById('ap-tabs'), list = document.getElementById('ap-list');
    if (!tabs || !list) return;
    if (A.boot.izinMenunggu !== d.menunggu.length) { A.boot.izinMenunggu = d.menunggu.length; A.updateBadges(); }
    tabs.innerHTML = `<button role="tab" data-tab="menunggu" aria-selected="${apv.tab === 'menunggu'}">Menunggu (${d.menunggu.length})</button><button role="tab" data-tab="diproses" aria-selected="${apv.tab === 'diproses'}">Diproses</button>`;
    const arr = apv.tab === 'menunggu' ? d.menunggu : d.diproses;
    if (!arr.length) {
      list.innerHTML = `<div class="card">${A.kosong('check-circle-2', apv.tab === 'menunggu' ? 'Semua pengajuan sudah diproses' : 'Belum ada riwayat', apv.tab === 'menunggu' ? 'Tidak ada yang menunggu persetujuan.' : '')}</div>`;
      const det = document.getElementById('ap-detail'); if (det) det.innerHTML = '';
      return;
    }
    if (window.innerWidth >= 1024 && (!apv.pilih || !arr.find((z) => z.id === apv.pilih))) apv.pilih = arr[0].id;
    list.innerHTML = arr.map((z) => `<button class="approve-item" data-id="${esc(z.id)}" aria-current="${z.id === apv.pilih}">
      <span class="avatar">${esc(A.inisial(z.nama))}</span>
      <span class="meta"><span class="row-between"><b>${esc(z.nama)}</b>${A.pill(apv.tab === 'menunggu' ? z.jenis : z.status)}</span>
        <small class="t-cap" style="display:block">${apv.tab === 'menunggu' ? 'diajukan ' + A.relatif(z.diajukan) : esc(z.jenis) + ' · ' + esc(z.diprosesOleh || '')}</small>
        <span class="t-body tnum" style="display:block;margin-top:2px">${z.jenis === 'Izin Jam' ? A.tglPendek(z.mulai) + ' (' + z.jamMulai + '–' + z.jamSelesai + ')' : A.rentang(z.mulai, z.selesai) + ' (' + z.hari + ' hari)'}</span>
        ${z.eskalasi ? `<small class="t-cap" style="color:var(--danger);display:block">${ic('alert-triangle', 'ic-xs')} Dieskalasi ke Admin (lewat 24 jam)</small>` : ''}
      </span></button>`).join('');
    if (window.innerWidth >= 1024) detailIzin(document.getElementById('ap-detail'), arr.find((z) => z.id === apv.pilih));
  }

  function pilihIzin(id) {
    apv.pilih = id;
    const d = A.get('izinTim'), z = d.menunggu.concat(d.diproses).find((x) => x.id === id);
    if (window.innerWidth >= 1024) { document.querySelectorAll('.approve-item').forEach((b) => b.setAttribute('aria-current', b.dataset.id === id)); detailIzin(document.getElementById('ap-detail'), z); return; }
    const s = A.sheet({ title: 'Detail Pengajuan', body: '<div id="ap-sheet"></div>' });
    detailIzin(s.$('#ap-sheet'), z, s);
  }

  const driveId = (u) => { const m = String(u || '').match(/\/d\/([\w-]{20,})|id=([\w-]{20,})/); return m ? m[1] || m[2] : ''; };

  function detailIzin(el, z, sheet) {
    if (!el || !z) return;
    const d = A.get('izinTim');
    const n = (d.izinBulanIni && d.izinBulanIni[z.idKaryawan]) || 0;
    const did = driveId(z.lampiran);
    el.innerHTML = `<article class="${sheet ? '' : 'card card-pad-lg'} stack-lg">
      <div class="row"><span class="avatar avatar-lg" style="width:56px;height:56px;font-size:18px">${esc(A.inisial(z.nama))}</span>
        <div class="grow"><h3 class="t-h2">${esc(z.nama)}</h3><p class="t-body muted">${esc(z.idKaryawan)}${z.jabatan ? ' · ' + esc(z.jabatan) : ''}</p></div>${A.pill(z.status)}</div>
      <dl class="detail-grid">
        <dt>Jenis</dt><dd>${A.pill(z.jenis)}</dd>
        <dt>${z.jenis === 'Izin Jam' ? 'Jam' : 'Durasi'}</dt><dd class="tnum">${z.jenis === 'Izin Jam' ? esc(z.jamMulai + '–' + z.jamSelesai) : z.hari + ' hari kerja'}</dd>
        <dt>Tanggal</dt><dd>${z.mulai === z.selesai ? A.tglPanjang(z.mulai) : A.tglSedang(z.mulai) + ' – ' + A.tglSedang(z.selesai)}</dd>
        <dt>Alasan</dt><dd style="white-space:pre-wrap">${esc(z.alasan)}</dd>
        <dt>Diajukan</dt><dd>${esc(z.diajukan || '')} <small class="muted">(${A.relatif(z.diajukan)})</small></dd>
        ${z.statusBukti ? `<dt>Bukti</dt><dd>${A.pill(z.statusBukti === 'Belum' ? 'Menunggu' : z.statusBukti)}${z.statusBukti === 'Belum' ? ' <small class="muted">boleh disusul maks. 2 hari</small>' : ''}</dd>` : ''}
        ${z.catatan ? `<dt>Catatan</dt><dd>${esc(z.catatan)}</dd>` : ''}
        ${z.diprosesOleh && z.status !== 'Menunggu' ? `<dt>Diproses</dt><dd>${esc(z.diprosesOleh)} · ${esc(z.diprosesPada || '')}</dd>` : ''}
      </dl>
      <p class="t-cap">${ic('info', 'ic-xs')} Riwayat izin disetujui bulan ini: ${n} kali</p>
      ${z.lampiran ? `<div class="preview">${did ? `<img src="https://drive.google.com/thumbnail?id=${esc(did)}&sz=w1000" alt="Lampiran pengajuan" loading="lazy" onerror="this.remove()">` : ''}
        <a class="btn btn-ghost btn-sm" href="${esc(z.lampiran)}" target="_blank" rel="noopener">${ic('external-link', 'ic-sm')}Buka lampiran di tab baru</a></div>` : ''}
      ${z.status === 'Menunggu' ? `<label class="field"><span>Catatan untuk karyawan (opsional)</span><textarea id="ap-cat" rows="2" maxlength="300"></textarea></label>
        <div class="row" style="gap:12px"><button class="btn btn-outline-danger grow" id="ap-tolak">${ic('x')}TOLAK</button><button class="btn btn-success grow" id="ap-setuju">${ic('check')}SETUJUI</button></div>` : ''}
    </article>`;
    if (z.status !== 'Menunggu') return;
    el.querySelector('#ap-setuju').addEventListener('click', () => putuskan(z, 'Disetujui', el.querySelector('#ap-cat').value, sheet));
    el.querySelector('#ap-tolak').addEventListener('click', async () => {
      const alasan = await A.confirm({ title: 'Tolak Pengajuan', message: `Pengajuan ${esc(z.jenis)} dari <b>${esc(z.nama)}</b> akan ditolak.`, ok: 'Tolak', danger: true,
        input: { label: 'Alasan penolakan', min: 3, error: 'Alasan penolakan wajib diisi.', placeholder: 'mis. Jadwal stok opname wajib hadir' } });
      if (alasan) putuskan(z, 'Ditolak', alasan, sheet);
    });
  }

  async function putuskan(z, keputusan, catatan, sheet) {
    const d = A.get('izinTim');
    // Optimistis: pindahkan dari "Menunggu" ke "Diproses" seketika
    const salinan = { menunggu: d.menunggu.slice(), diproses: d.diproses.slice() };
    d.menunggu = d.menunggu.filter((x) => x.id !== z.id);
    d.diproses.unshift(Object.assign({}, z, { status: keputusan, catatan, diprosesOleh: A.me.nama }));
    apv.pilih = null; A.put('izinTim', d);
    if (sheet) sheet.close();
    tampilApv();
    try {
      const r = await A.call('izinPutuskan', { id: z.id, keputusan, catatan });
      const i = d.diproses.findIndex((x) => x.id === z.id); if (i > -1) d.diproses[i] = r.izin;
      A.put('izinTim', d);
      A.invalidate('dashboard', 'rekap:' + A.today().slice(0, 7));
      A.toast(`Pengajuan ${z.nama} ${keputusan.toLowerCase()}.`, 'success');
    } catch (e) {
      d.menunggu = salinan.menunggu; d.diproses = salinan.diproses; A.put('izinTim', d); tampilApv(); A.err(e);
      if (e.code === 'STATUS') A.refresh('izinTim', 'izinTim').then(() => A.isCurrent() && tampilApv()).catch(() => {});
    }
  }

  // =============================================================
  // REKAP & LAPORAN
  // =============================================================
  const rk = { bulan: null, karyawan: '', status: '', cari: '', tab: 'rekap', hal: 1 };
  const PER_HAL = 25;

  P.rekap = {
    prefetch() { const ym = rk.bulan || A.today().slice(0, 7); A.swr('rekap:' + ym, 'rekap', { bulan: ym }, 120000).catch(() => {}); },
    render(main) {
      if (!rk.bulan) rk.bulan = A.today().slice(0, 7);
      const bln = Array.from({ length: 12 }, (_, i) => A.addMonths(A.today().slice(0, 7), -i));
      main.innerHTML = `
        <div class="mobile-head"><h1>Rekap & Laporan</h1></div>
        <div class="page-head"><div class="desk-only"><h2 class="t-h1">Rekap & Laporan</h2></div>
          <div class="row wrap"><button class="btn btn-secondary btn-sm" id="rk-xlsx">${ic('file-spreadsheet', 'ic-sm')}Unduh Excel</button><button class="btn btn-secondary btn-sm" id="rk-pdf">${ic('printer', 'ic-sm')}Cetak PDF</button>
          ${A.isAdmin() ? `<button class="btn btn-primary btn-sm" id="rk-manual">${ic('pencil', 'ic-sm')}Koreksi manual</button>` : ''}</div></div>
        <div class="toolbar">
          <select class="select-sm" id="rk-bulan" aria-label="Bulan">${bln.map((b) => `<option value="${b}" ${b === rk.bulan ? 'selected' : ''}>${A.bulanNama(b)}</option>`).join('')}</select>
          <select class="select-sm" id="rk-kar" aria-label="Karyawan"><option value="">Semua Karyawan</option></select>
          <select class="select-sm" id="rk-st" aria-label="Status"><option value="">Semua Status</option>${['Hadir', 'Terlambat', 'Izin', 'Sakit', 'Cuti', 'Alpa'].map((s) => `<option ${s === rk.status ? 'selected' : ''}>${s}</option>`).join('')}</select>
          <div class="search">${ic('search')}<input id="rk-cari" placeholder="Cari nama…" value="${esc(rk.cari)}" aria-label="Cari"></div>
        </div>
        <div class="tabs" role="tablist" id="rk-tabs"><button role="tab" data-tab="rekap" aria-selected="${rk.tab === 'rekap'}">Rekap Bulanan</button><button role="tab" data-tab="detail" aria-selected="${rk.tab === 'detail'}">Detail Harian</button></div>
        <div id="rk-body">${A.skeleton(5)}</div>`;
      const $ = (s) => main.querySelector(s);
      $('#rk-bulan').addEventListener('change', (e) => { rk.bulan = e.target.value; rk.hal = 1; muatRekap(); });
      $('#rk-kar').addEventListener('change', (e) => { rk.karyawan = e.target.value; rk.hal = 1; tampilRekap(); });
      $('#rk-st').addEventListener('change', (e) => { rk.status = e.target.value; rk.hal = 1; if (rk.status) rk.tab = 'detail'; tampilRekap(); });
      $('#rk-cari').addEventListener('input', A.debounce((e) => { rk.cari = e.target.value; rk.hal = 1; tampilRekap(); }, 120));
      $('#rk-tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) { rk.tab = b.dataset.tab; rk.hal = 1; tampilRekap(); } });
      $('#rk-xlsx').addEventListener('click', unduhExcel);
      $('#rk-pdf').addEventListener('click', cetakPdf);
      if ($('#rk-manual')) $('#rk-manual').addEventListener('click', () => koreksi(null));
      $('#rk-body').addEventListener('click', (e) => {
        const b = e.target.closest('[data-kor]'); if (b) { const d = A.get('rekap:' + rk.bulan); koreksi(d.detail.find((x) => x.id === b.dataset.kor)); }
        const pg = e.target.closest('[data-hal]'); if (pg) { rk.hal = +pg.dataset.hal; tampilRekap(); }
      });
      muatRekap();
    }
  };

  function muatRekap() {
    const key = 'rekap:' + rk.bulan;
    if (A.get(key)) tampilRekap(); else { const b = document.getElementById('rk-body'); if (b) b.innerHTML = A.skeleton(5); }
    A.swr(key, 'rekap', { bulan: rk.bulan }, 60000).then(() => A.isCurrent() && tampilRekap()).catch(A.err);
    if (A.get(key) && A.age(key) >= 60000) A.refresh(key, 'rekap', { bulan: rk.bulan }).then(() => A.isCurrent() && tampilRekap()).catch(() => {});
  }

  function dataTersaring() {
    const d = A.get('rekap:' + rk.bulan);
    if (!d) return null;
    const q = rk.cari.trim().toLowerCase();
    const cocokNama = (n, id) => (!q || n.toLowerCase().includes(q)) && (!rk.karyawan || id === rk.karyawan);
    return {
      d,
      ringkasan: d.ringkasan.filter((p) => cocokNama(p.nama, p.id)),
      detail: d.detail.filter((r) => cocokNama(r.nama, r.idKaryawan) && (!rk.status || r.status === rk.status))
    };
  }

  function tampilRekap() {
    const body = document.getElementById('rk-body'); if (!body) return;
    const f = dataTersaring(); if (!f) return;
    const sel = document.getElementById('rk-kar');
    if (sel && sel.options.length !== f.d.ringkasan.length + 1) {
      sel.innerHTML = '<option value="">Semua Karyawan</option>' + f.d.ringkasan.map((p) => `<option value="${esc(p.id)}" ${p.id === rk.karyawan ? 'selected' : ''}>${esc(p.nama)}</option>`).join('');
    }
    document.querySelectorAll('#rk-tabs [data-tab]').forEach((b) => b.setAttribute('aria-selected', b.dataset.tab === rk.tab));
    if (rk.tab === 'rekap') {
      if (!f.ringkasan.length) { body.innerHTML = `<div class="card">${A.kosong('file-spreadsheet', 'Belum ada data', 'Tidak ada data kehadiran untuk filter ini.')}</div>`; return; }
      const t = f.ringkasan.reduce((s, p) => { ['hariKerja', 'hadir', 'terlambat', 'menitTerlambat', 'izin', 'sakit', 'cuti', 'alpa', 'menitKerja', 'izinJam'].forEach((k) => { s[k] = (s[k] || 0) + p[k]; }); return s; }, {});
      body.innerHTML = `<p class="t-cap" style="margin-bottom:8px">${f.d.hariKerja} hari kerja s.d. ${f.d.bulan === A.today().slice(0, 7) ? 'hari ini' : 'akhir bulan'} · ${f.ringkasan.length} karyawan</p>
        <div class="table-wrap"><table class="tbl"><thead><tr><th>Nama</th><th class="r">Hari Kerja</th><th class="r">Hadir</th><th class="r">Terlambat (x)</th><th class="r">Terlambat (mnt)</th><th class="r">Izin</th><th class="r">Sakit</th><th class="r">Cuti</th><th class="r">Izin Jam</th><th class="r">Alpa</th><th class="r">Total Jam</th></tr></thead><tbody>
        ${f.ringkasan.map((p) => `<tr><td><div class="who"><span class="avatar">${esc(A.inisial(p.nama))}</span><div><b>${esc(p.nama)}</b><small>${esc(p.jabatan || p.id)}</small></div></div></td>
          <td class="r">${p.hariKerja}</td><td class="r">${p.hadir}</td><td class="r">${p.terlambat}</td><td class="r">${p.menitTerlambat}</td><td class="r">${p.izin}</td>
          <td class="r">${p.sakit}${p.sakit ? ` <small class="muted">(${p.sakitSurat} surat)</small>` : ''}</td><td class="r">${p.cuti}</td><td class="r">${p.izinJam}</td>
          <td class="r" style="${p.alpa ? 'color:var(--danger);font-weight:700' : ''}">${p.alpa}</td><td class="r">${A.durasi(p.menitKerja)}</td></tr>`).join('')}</tbody>
        <tfoot><tr><td>Total (${f.ringkasan.length} karyawan)</td><td class="r">${t.hariKerja}</td><td class="r">${t.hadir}</td><td class="r">${t.terlambat}</td><td class="r">${t.menitTerlambat}</td><td class="r">${t.izin}</td><td class="r">${t.sakit}</td><td class="r">${t.cuti}</td><td class="r">${t.izinJam}</td><td class="r">${t.alpa}</td><td class="r">${A.durasi(t.menitKerja)}</td></tr></tfoot></table></div>`;
      return;
    }
    const rows = f.detail, n = rows.length, hal = Math.min(rk.hal, Math.max(1, Math.ceil(n / PER_HAL)));
    const page = rows.slice((hal - 1) * PER_HAL, hal * PER_HAL);
    if (!n) { body.innerHTML = `<div class="card">${A.kosong('calendar-x-2', 'Tidak ada data', 'Ubah filter bulan, karyawan, atau status.')}</div>`; return; }
    const jml = Math.ceil(n / PER_HAL);
    body.innerHTML = `<div class="table-wrap"><table class="tbl"><thead><tr><th>Tanggal</th><th>Nama</th><th>Masuk</th><th>Pulang</th><th class="r">Jarak</th><th class="r">Durasi</th><th>Status</th><th>Keterangan</th>${A.isAdmin() ? '<th class="r">Aksi</th>' : ''}</tr></thead><tbody>
      ${page.map((r) => `<tr><td class="tnum">${A.tglPendek(r.tanggal)}</td><td>${esc(r.nama)}</td><td class="tnum">${A.jam(r.masuk)}</td><td class="tnum">${A.jam(r.pulang)}</td>
        <td class="r">${r.jarakMasuk != null ? r.jarakMasuk + ' m' : '—'}</td><td class="r">${A.durasi(r.durasi)}</td><td>${A.pill(r.status)}</td>
        <td style="white-space:normal;min-width:160px;font-size:13px">${esc(String(r.ket || '—').replace(/\s*\(IZ\w+\)/, ''))}${r.foto ? ` <a href="${esc(r.foto)}" target="_blank" rel="noopener">${ic('camera', 'ic-xs')}</a>` : ''}</td>
        ${A.isAdmin() ? `<td class="r"><button class="btn btn-ghost btn-sm" data-kor="${esc(r.id)}">${ic('pencil', 'ic-sm')}Koreksi</button></td>` : ''}</tr>`).join('')}</tbody></table>
      <div class="pager"><span>${(hal - 1) * PER_HAL + 1}–${Math.min(hal * PER_HAL, n)} dari ${n}</span><div class="row">
        <button class="btn-icon" data-hal="${hal - 1}" ${hal <= 1 ? 'disabled' : ''} aria-label="Sebelumnya">${ic('chevron-left')}</button><span class="tnum">${hal}/${jml}</span>
        <button class="btn-icon" data-hal="${hal + 1}" ${hal >= jml ? 'disabled' : ''} aria-label="Berikutnya">${ic('chevron-right')}</button></div></div></div>`;
  }

  function unduhExcel() {
    const f = dataTersaring(); if (!f) return A.toast('Data belum dimuat.', 'warn');
    const jam = (m) => +(m / 60).toFixed(2);
    A.unduhXlsx([
      { name: 'Rekap ' + f.d.bulan, widths: [10, 26, 18, 11, 8, 13, 15, 7, 7, 12, 7, 9, 7, 11],
        rows: [['ID', 'Nama', 'Jabatan', 'Hari Kerja', 'Hadir', 'Terlambat (x)', 'Terlambat (mnt)', 'Izin', 'Sakit', 'Sakit (surat)', 'Cuti', 'Izin Jam', 'Alpa', 'Total Jam']]
          .concat(f.ringkasan.map((p) => [p.id, p.nama, p.jabatan, p.hariKerja, p.hadir, p.terlambat, p.menitTerlambat, p.izin, p.sakit, p.sakitSurat, p.cuti, p.izinJam, p.alpa, jam(p.menitKerja)])) },
      { name: 'Detail Harian', widths: [12, 10, 26, 9, 9, 10, 12, 12, 12, 40],
        rows: [['Tanggal', 'ID', 'Nama', 'Masuk', 'Pulang', 'Jarak (m)', 'Durasi (mnt)', 'Terlambat (mnt)', 'Status', 'Keterangan']]
          .concat(f.detail.map((r) => [r.tanggal, r.idKaryawan, r.nama, A.jam(r.masuk).replace('--:--', ''), A.jam(r.pulang).replace('--:--', ''), r.jarakMasuk == null ? '' : r.jarakMasuk, r.durasi, r.terlambat, r.status, String(r.ket || '').replace(/\s*\(IZ\w+\)/, '')])) }
    ], `Rekap Absensi ${A.bulanNama(f.d.bulan)}.xlsx`);
    A.toast('File Excel diunduh.', 'success');
  }

  function cetakPdf() {
    const f = dataTersaring(); if (!f) return A.toast('Data belum dimuat.', 'warn');
    const p = A.boot.pengaturan;
    const area = document.getElementById('print-area');
    const tabel = rk.tab === 'rekap'
      ? `<table><thead><tr><th>Nama</th><th class="r">Hari Kerja</th><th class="r">Hadir</th><th class="r">Terlambat</th><th class="r">Mnt</th><th class="r">Izin</th><th class="r">Sakit</th><th class="r">Cuti</th><th class="r">Alpa</th><th class="r">Total Jam</th></tr></thead><tbody>
        ${f.ringkasan.map((x) => `<tr><td>${esc(x.nama)}</td><td class="r">${x.hariKerja}</td><td class="r">${x.hadir}</td><td class="r">${x.terlambat}</td><td class="r">${x.menitTerlambat}</td><td class="r">${x.izin}</td><td class="r">${x.sakit}</td><td class="r">${x.cuti}</td><td class="r">${x.alpa}</td><td class="r">${A.durasi(x.menitKerja)}</td></tr>`).join('')}</tbody></table>`
      : `<table><thead><tr><th>Tanggal</th><th>Nama</th><th>Masuk</th><th>Pulang</th><th class="r">Jarak</th><th class="r">Durasi</th><th>Status</th><th>Keterangan</th></tr></thead><tbody>
        ${f.detail.map((r) => `<tr><td>${A.tglPendek(r.tanggal)}</td><td>${esc(r.nama)}</td><td>${A.jam(r.masuk)}</td><td>${A.jam(r.pulang)}</td><td class="r">${r.jarakMasuk != null ? r.jarakMasuk + ' m' : '—'}</td><td class="r">${A.durasi(r.durasi)}</td><td>${esc(r.status)}</td><td>${esc(String(r.ket || '').replace(/\s*\(IZ\w+\)/, ''))}</td></tr>`).join('')}</tbody></table>`;
    area.innerHTML = `<div class="kop">${p.LogoURL ? `<img src="${esc(p.LogoURL)}" alt="">` : ''}<div><h1>${esc(p.NamaPerusahaan || '')}</h1><div>${esc(p.AlamatPerusahaan || '')}</div></div></div>
      <h2>${rk.tab === 'rekap' ? 'Rekap Kehadiran' : 'Detail Kehadiran Harian'} ${A.bulanNama(f.d.bulan)}</h2>${tabel}
      <div class="ttd"><div>${esc(A.tglSedang(A.today()))}<br>Mengetahui,<br><br><br><br><b>Pemilik</b></div></div>`;
    setTimeout(() => window.print(), 50);
  }

  function koreksi(r) {
    const d = A.get('rekap:' + rk.bulan);
    const manual = !r;
    const opsi = (d ? d.ringkasan : []).map((p) => `<option value="${esc(p.id)}">${esc(p.nama)}</option>`).join('');
    const s = A.sheet({
      title: 'Koreksi Absensi',
      body: `<form class="form-grid form-grid-2" id="f-kor" novalidate>
        ${manual ? `<label class="field"><span>Karyawan</span><select id="k-kar">${opsi}</select></label><label class="field"><span>Tanggal</span><input type="date" id="k-tgl" max="${A.today()}" value="${A.today()}"></label>`
          : `<div class="field span-2"><span class="t-cap">Karyawan & tanggal</span><b>${esc(r.nama)} · ${A.tglPanjang(r.tanggal)}</b></div>`}
        <label class="field"><span>Jam Masuk</span><input type="time" id="k-masuk" value="${r && r.masuk ? A.jam(r.masuk) : ''}"></label>
        <label class="field"><span>Jam Pulang</span><input type="time" id="k-pulang" value="${r && r.pulang ? A.jam(r.pulang) : ''}"></label>
        <label class="field span-2"><span>Status</span><select id="k-status">${['Hadir', 'Terlambat', 'Izin', 'Sakit', 'Cuti', 'Alpa', 'Libur'].map((x) => `<option ${r && r.status === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
        <label class="field span-2"><span>Alasan koreksi</span><textarea id="k-alasan" rows="3" maxlength="200" placeholder="mis. Lupa absen pulang, dikonfirmasi CCTV"></textarea></label>
        <div class="alert alert-info span-2">${ic('info')}<span>Perubahan dicatat di Log Aktivitas.</span></div>
        <div class="alert alert-danger span-2" id="k-err" hidden></div></form>`,
      foot: '<button class="btn btn-secondary" data-close>Batal</button><button class="btn btn-primary" id="k-simpan">Simpan Koreksi</button>'
    });
    s.$('#k-simpan').addEventListener('click', async () => {
      const err = s.$('#k-err'); err.hidden = true;
      const data = { idKaryawan: manual ? s.$('#k-kar').value : r.idKaryawan, tanggal: manual ? s.$('#k-tgl').value : r.tanggal,
        masuk: s.$('#k-masuk').value, pulang: s.$('#k-pulang').value, status: s.$('#k-status').value, alasan: s.$('#k-alasan').value.trim() };
      if (data.alasan.length < 5) { err.hidden = false; err.textContent = 'Alasan koreksi wajib diisi (min. 5 karakter).'; return; }
      A.busy(s.$('#k-simpan'), true, 'Menyimpan…');
      try {
        const res = await A.call('absenKoreksi', data);
        const cur = A.get('rekap:' + rk.bulan);
        if (cur && data.tanggal.slice(0, 7) === rk.bulan) {
          const i = cur.detail.findIndex((x) => x.id === res.absen.id);
          if (i > -1) cur.detail[i] = res.absen; else cur.detail.unshift(res.absen);
          A.put('rekap:' + rk.bulan, cur);
        }
        s.close(); tampilRekap(); A.toast('Koreksi tersimpan dan tercatat di Log.', 'success');
        A.invalidate('dashboard', 'logList');
        A.refresh('rekap:' + rk.bulan, 'rekap', { bulan: rk.bulan }).then(() => A.isCurrent() && tampilRekap()).catch(() => {});
      } catch (e) { A.busy(s.$('#k-simpan'), false); err.hidden = false; err.textContent = e.message; }
    });
  }

  // =============================================================
  // MASTER (Admin) — data bersama untuk Karyawan/Lokasi/Libur/Pengaturan
  // =============================================================
  const master = () => A.swr('masterAdmin', 'masterAdmin', {}, 120000);
  const masterSegar = () => A.refresh('masterAdmin', 'masterAdmin');
  function denganMaster(el, fn) {
    const c = A.get('masterAdmin');
    if (c) fn(c); else el.innerHTML = A.skeleton(4);
    master().then((m) => { if (A.isCurrent() && (!c || A.age('masterAdmin') < 1000)) fn(m); }).catch(A.err);
  }
  const ubahMaster = (fn) => { const m = A.get('masterAdmin'); if (m) { fn(m); A.put('masterAdmin', m); } };

  // ---------------- Karyawan ----------------
  const ky = { cari: '', peran: '', status: '' };
  P.karyawan = {
    prefetch() { master().catch(() => {}); },
    render(main) {
      main.innerHTML = head('Data Karyawan', 'Tambah, ubah, dan nonaktifkan karyawan', `<button class="btn btn-primary btn-sm" data-tambah>${ic('plus', 'ic-sm')}Tambah Karyawan</button>`) + `
        <div class="toolbar"><div class="search">${ic('search')}<input id="ky-cari" placeholder="Cari nama atau ID…" value="${esc(ky.cari)}" aria-label="Cari karyawan"></div>
          <select class="select-sm" id="ky-peran" aria-label="Peran"><option value="">Semua Peran</option>${['Admin', 'Atasan', 'Karyawan'].map((p) => `<option ${p === ky.peran ? 'selected' : ''}>${p}</option>`).join('')}</select>
          <select class="select-sm" id="ky-status" aria-label="Status"><option value="">Semua Status</option>${['Aktif', 'Nonaktif'].map((p) => `<option ${p === ky.status ? 'selected' : ''}>${p}</option>`).join('')}</select></div>
        <div id="ky-body"></div>`;
      main.querySelectorAll('[data-tambah]').forEach((b) => b.addEventListener('click', () => formKaryawan(null)));
      main.querySelector('#ky-cari').addEventListener('input', A.debounce((e) => { ky.cari = e.target.value; tampilKy(); }, 120));
      main.querySelector('#ky-peran').addEventListener('change', (e) => { ky.peran = e.target.value; tampilKy(); });
      main.querySelector('#ky-status').addEventListener('change', (e) => { ky.status = e.target.value; tampilKy(); });
      main.querySelector('#ky-body').addEventListener('click', aksiKy);
      denganMaster(main.querySelector('#ky-body'), tampilKy);
    }
  };

  function tampilKy() {
    const el = document.getElementById('ky-body'), m = A.get('masterAdmin');
    if (!el || !m) return;
    const q = ky.cari.trim().toLowerCase();
    const list = m.karyawan.filter((k) => (!q || k.nama.toLowerCase().includes(q) || k.id.toLowerCase().includes(q)) && (!ky.peran || k.peran === ky.peran) && (!ky.status || k.status === ky.status));
    if (!list.length) { el.innerHTML = `<div class="card">${A.kosong('users', m.karyawan.length ? 'Tidak ada yang cocok' : 'Belum ada karyawan', '', m.karyawan.length ? '' : `<button class="btn btn-primary" data-tambah2>${ic('plus', 'ic-sm')}Tambah Karyawan</button>`)}</div>`; return; }
    const aksi = (k) => `<div class="actions" data-id="${esc(k.id)}">
      <button class="btn-icon" data-a="edit" title="Ubah" aria-label="Ubah ${esc(k.nama)}">${ic('pencil', 'ic-sm')}</button>
      <button class="btn-icon" data-a="pin" title="Reset PIN" aria-label="Reset PIN ${esc(k.nama)}">${ic('key-round', 'ic-sm')}</button>
      <button class="btn-icon" data-a="hp" title="Reset perangkat" aria-label="Reset perangkat ${esc(k.nama)}" ${k.perangkat === 'Terdaftar' ? '' : 'disabled style="opacity:.35"'}>${ic('smartphone', 'ic-sm')}</button>
      <button class="btn-icon ${k.status === 'Aktif' ? 'danger' : ''}" data-a="status" title="${k.status === 'Aktif' ? 'Nonaktifkan' : 'Aktifkan'}" aria-label="${k.status === 'Aktif' ? 'Nonaktifkan' : 'Aktifkan'} ${esc(k.nama)}" ${k.id === A.me.id ? 'disabled style="opacity:.35"' : ''}>${ic('power', 'ic-sm')}</button></div>`;
    if (window.innerWidth < 1024) {
      el.innerHTML = '<div class="card"><div class="list">' + list.map((k) => `<div class="list-item"><span class="avatar">${esc(A.inisial(k.nama))}</span>
        <div class="meta"><b>${esc(k.nama)}</b><small>${esc(k.id)} · ${esc(k.jabatan || '—')}</small><div class="row" style="gap:4px;margin-top:4px;flex-wrap:wrap">${A.pill(k.peran)}${A.pill(k.status)}${A.pill(k.perangkat === 'Terdaftar' ? 'Terdaftar' : 'Belum')}</div></div>
        ${aksi(k)}</div>`).join('') + '</div></div>';
      return;
    }
    el.innerHTML = `<div class="table-wrap"><table class="tbl"><thead><tr><th>ID</th><th>Nama</th><th>Shift</th><th>Atasan</th><th>Peran</th><th>Status</th><th>Perangkat</th><th class="r">Aksi</th></tr></thead><tbody>
      ${list.map((k) => `<tr style="${k.status === 'Nonaktif' ? 'opacity:.6' : ''}"><td class="tnum">${esc(k.id)}</td><td><div class="who"><span class="avatar">${esc(A.inisial(k.nama))}</span><div><b>${esc(k.nama)}</b><small>${esc(k.jabatan || '—')}</small></div></div></td>
        <td>${esc(k.shift)}</td><td>${esc(k.atasan || '—')}</td><td>${A.pill(k.peran)}</td><td>${A.pill(k.status)}</td>
        <td title="${esc(k.namaPerangkat || '')}">${A.pill(k.perangkat === 'Terdaftar' ? 'Terdaftar' : 'Belum')}</td><td>${aksi(k)}</td></tr>`).join('')}</tbody></table></div>`;
  }

  async function aksiKy(e) {
    if (e.target.closest('[data-tambah2]')) return formKaryawan(null);
    const b = e.target.closest('[data-a]'); if (!b) return;
    const id = b.closest('[data-id]').dataset.id, m = A.get('masterAdmin'), k = m.karyawan.find((x) => x.id === id);
    const ganti = (baru) => ubahMaster((mm) => { const i = mm.karyawan.findIndex((x) => x.id === baru.id); if (i > -1) mm.karyawan[i] = baru; });
    if (b.dataset.a === 'edit') return formKaryawan(k);
    if (b.dataset.a === 'pin') {
      if (!(await A.confirm({ title: 'Reset PIN?', message: `PIN <b>${esc(k.nama)}</b> akan diganti PIN sementara. Sesi di HP-nya berakhir dan ia wajib membuat PIN baru.`, ok: 'Reset PIN', icon: 'key-round' }))) return;
      A.busy(b, true);
      try { const d = await A.call('karyawanResetPin', { id }); tampilPin(k, d.pinSementara, 'PIN berhasil direset'); } catch (x) { A.err(x); } finally { A.busy(b, false); }
    }
    if (b.dataset.a === 'hp') {
      if (!(await A.confirm({ title: 'Reset perangkat', message: `Lepas HP terdaftar milik <b>${esc(k.nama)}</b>? Karyawan akan mendaftarkan HP baru saat login berikutnya.`, ok: 'Reset', danger: true, icon: 'smartphone' }))) return;
      A.busy(b, true);
      try { const d = await A.call('karyawanResetHP', { id }); ganti(d.karyawan); tampilKy(); A.toast('Perangkat direset.', 'success'); } catch (x) { A.busy(b, false); A.err(x); }
    }
    if (b.dataset.a === 'status') {
      const nonaktif = k.status === 'Aktif';
      if (!(await A.confirm({ title: nonaktif ? 'Nonaktifkan karyawan?' : 'Aktifkan kembali?', message: nonaktif ? `<b>${esc(k.nama)}</b> tidak bisa login lagi. Riwayat absensinya tetap tersimpan.` : `<b>${esc(k.nama)}</b> bisa login kembali.`, ok: nonaktif ? 'Nonaktifkan' : 'Aktifkan', danger: nonaktif, icon: 'power' }))) return;
      // Optimistis
      const lama = k.status; k.status = nonaktif ? 'Nonaktif' : 'Aktif'; tampilKy();
      try { const d = await A.call('karyawanStatus', { id, status: k.status }); ganti(d.karyawan); A.invalidate('dashboard'); A.toast('Status diperbarui.', 'success'); }
      catch (x) { k.status = lama; tampilKy(); A.err(x); }
    }
  }

  function tampilPin(k, pin, judul) {
    const s = A.sheet({
      title: judul,
      body: `<div class="stack-lg"><p class="t-body">Sampaikan ID dan PIN sementara ini ke <b>${esc(k.nama)}</b>. PIN hanya tampil sekali.</p>
        <div class="detail-grid"><dt>ID Karyawan</dt><dd class="tnum"><b>${esc(k.id)}</b></dd></div>
        <div class="pin-box" id="pin-val">${esc(pin)}</div>
        <p class="t-cap">${ic('info', 'ic-xs')} Karyawan wajib mengganti PIN saat login pertama.</p></div>`,
      foot: `<button class="btn btn-secondary" id="pin-copy">${ic('copy', 'ic-sm')}Salin</button><button class="btn btn-primary" data-close>Tutup</button>`,
      persistent: true
    });
    s.$('#pin-copy').addEventListener('click', () => {
      const t = `ID: ${k.id}\nPIN sementara: ${pin}`;
      (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => A.toast('Disalin.', 'success'), () => A.toast('Salin manual: ' + pin, 'info'));
    });
  }

  function formKaryawan(k) {
    const m = A.get('masterAdmin'), baru = !k;
    const atasan = m.karyawan.filter((x) => ['Atasan', 'Admin'].includes(x.peran) && x.status === 'Aktif' && (!k || x.id !== k.id));
    const s = A.sheet({
      title: baru ? 'Tambah Karyawan' : 'Ubah Karyawan', wide: true,
      body: `<form class="form-grid form-grid-2" id="f-ky" novalidate>
        <label class="field"><span>ID Karyawan</span><input id="ky-id" value="${esc(k ? k.id : '')}" ${baru ? 'placeholder="Kosongkan = otomatis (K001…)"' : 'disabled'} autocapitalize="characters"></label>
        <label class="field"><span>Nama Lengkap</span><input id="ky-nama" value="${esc(k ? k.nama : '')}" required></label>
        <label class="field"><span>Jabatan</span><input id="ky-jab" value="${esc(k ? k.jabatan : '')}"></label>
        <label class="field"><span>Peran</span><select id="ky-peran2">${['Karyawan', 'Atasan', 'Admin'].map((p) => `<option ${k && k.peran === p ? 'selected' : ''}>${p}</option>`).join('')}</select></label>
        <label class="field"><span>Email</span><input id="ky-email" type="email" value="${esc(k ? k.email : '')}" placeholder="untuk notifikasi izin"></label>
        <label class="field"><span>No. WA</span><input id="ky-wa" inputmode="tel" value="${esc(k ? k.noWA : '')}"></label>
        <label class="field"><span>Shift</span><select id="ky-shift">${m.shift.map((x) => `<option value="${esc(x.id)}" ${k && k.idShift === x.id ? 'selected' : ''}>${esc(x.nama)} (${x.masuk}–${x.pulang})</option>`).join('')}</select></label>
        <label class="field"><span>Atasan</span><select id="ky-atasan"><option value="">— Tidak ada (langsung Admin) —</option>${atasan.map((x) => `<option value="${esc(x.id)}" ${k && k.idAtasan === x.id ? 'selected' : ''}>${esc(x.nama)} (${x.peran})</option>`).join('')}</select></label>
        <label class="field"><span>Jatah cuti / tahun</span><input id="ky-cuti" type="number" min="0" max="60" value="${k ? k.jatahCuti : esc(m.pengaturan.JatahCutiDefault || 12)}"></label>
        <div class="alert alert-info span-2">${ic('info')}<span>Karyawan tidak dihapus, hanya dinonaktifkan — riwayat tetap utuh.</span></div>
        <div class="alert alert-danger span-2" id="ky-err" hidden></div></form>`,
      foot: `<button class="btn btn-secondary" data-close>Batal</button><button class="btn btn-primary" id="ky-simpan">Simpan</button>`
    });
    s.$('#ky-simpan').addEventListener('click', async () => {
      const err = s.$('#ky-err'); err.hidden = true;
      const data = { baru, id: baru ? s.$('#ky-id').value.trim() : k.id, nama: s.$('#ky-nama').value.trim(), jabatan: s.$('#ky-jab').value.trim(), peran: s.$('#ky-peran2').value,
        email: s.$('#ky-email').value.trim(), noWA: s.$('#ky-wa').value.trim(), idShift: s.$('#ky-shift').value, idAtasan: s.$('#ky-atasan').value, jatahCuti: s.$('#ky-cuti').value };
      if (data.nama.length < 2) { err.hidden = false; err.textContent = 'Nama wajib diisi.'; s.$('#ky-nama').focus(); return; }
      A.busy(s.$('#ky-simpan'), true, 'Menyimpan…');
      try {
        const d = await A.call('karyawanSimpan', data);
        ubahMaster((mm) => { const i = mm.karyawan.findIndex((x) => x.id === d.karyawan.id); if (i > -1) mm.karyawan[i] = d.karyawan; else mm.karyawan.push(d.karyawan); });
        s.close(); tampilKy(); A.invalidate('dashboard', 'rekap:' + A.today().slice(0, 7));
        if (d.pinSementara) tampilPin(d.karyawan, d.pinSementara, 'Karyawan ditambahkan');
        else A.toast('Data karyawan disimpan.', 'success');
      } catch (x) { A.busy(s.$('#ky-simpan'), false); err.hidden = false; err.textContent = x.message; }
    });
  }

  // ---------------- Lokasi & Shift ----------------
  P.lokasi = {
    prefetch() { master().catch(() => {}); },
    render(main) {
      main.innerHTML = head('Lokasi Kantor & Shift', 'Titik kantor, radius absen, dan jam kerja') + `<div class="grid grid-2-lg" id="lk-body"></div>`;
      denganMaster(main.querySelector('#lk-body'), tampilLokasi);
    }
  };

  function tampilLokasi(m) {
    const el = document.getElementById('lk-body'); if (!el) return;
    const l = m.lokasi;
    el.innerHTML = `
      <article class="card card-pad-lg stack-lg"><div class="card-head" style="margin:0"><h3>Lokasi Kantor</h3>${l.lat ? `<a class="btn btn-ghost btn-sm" target="_blank" rel="noopener" href="https://www.google.com/maps?q=${esc(l.lat)},${esc(l.lng)}">${ic('external-link', 'ic-sm')}Lihat di peta</a>` : ''}</div>
        <svg class="radar" viewBox="0 0 200 200" aria-hidden="true" id="lk-radar"></svg>
        <form class="form-grid form-grid-2" id="f-lok" novalidate>
          <label class="field span-2"><span>Nama Lokasi</span><input id="l-nama" value="${esc(l.nama || '')}"></label>
          <label class="field"><span>Latitude</span><input id="l-lat" inputmode="decimal" value="${esc(l.lat || '')}" placeholder="-6.200000"></label>
          <label class="field"><span>Longitude</span><input id="l-lng" inputmode="decimal" value="${esc(l.lng || '')}" placeholder="106.816666"></label>
          <label class="field"><span>Radius (meter)</span><input id="l-rad" type="number" min="10" max="1000" value="${l.radius}"></label>
          <label class="field"><span>Maks. Akurasi GPS (meter)</span><input id="l-acc" type="number" min="5" max="500" value="${l.maksAkurasi}"></label>
          <div class="alert alert-info span-2">${ic('info')}<span>Di dalam gedung, akurasi GPS HP bisa melebar hingga 20–50 m. Ambil titik kantor dari tengah area kerja.</span></div>
          <div class="row span-2 wrap" style="gap:12px"><button type="button" class="btn btn-secondary" id="l-gps">${ic('crosshair', 'ic-sm')}Pakai lokasi saya sekarang</button>
            <button class="btn btn-primary" id="l-simpan" type="submit">Simpan Lokasi</button></div>
        </form></article>
      <article class="card card-pad-lg"><div class="card-head"><h3>Shift Kerja</h3><button class="btn btn-primary btn-sm" id="sh-tambah">${ic('plus', 'ic-sm')}Tambah Shift</button></div>
        <div class="table-wrap"><table class="tbl"><thead><tr><th>Nama Shift</th><th>Masuk</th><th>Pulang</th><th class="r">Toleransi</th><th class="r">Karyawan</th><th class="r">Aksi</th></tr></thead><tbody>
        ${m.shift.map((s) => `<tr><td><b>${esc(s.nama)}</b></td><td class="tnum">${esc(s.masuk)}</td><td class="tnum">${esc(s.pulang)}</td><td class="r">${s.toleransi} mnt</td><td class="r">${s.jumlah}</td>
          <td class="r"><button class="btn-icon" data-sh="${esc(s.id)}" aria-label="Ubah shift ${esc(s.nama)}">${ic('pencil', 'ic-sm')}</button></td></tr>`).join('')}</tbody></table></div>
        <p class="t-cap" style="margin-top:12px">Absen sampai jam masuk + toleransi dihitung Hadir; lewat dari itu dihitung Terlambat.</p></article>`;
    const $ = (s) => el.querySelector(s);
    const radar = () => {
      const r = +$('#l-rad').value || 30, a = +$('#l-acc').value || 30, sc = 80 / Math.max(r, a, 1);
      $('#lk-radar').innerHTML = `<circle cx="100" cy="100" r="${Math.max(6, r * sc)}" fill="#16A34A" fill-opacity=".1" stroke="#16A34A" stroke-dasharray="5 4"/>
        <circle cx="100" cy="100" r="${Math.max(4, a * sc)}" fill="none" stroke="#2563EB" stroke-opacity=".5"/><circle cx="100" cy="100" r="5" fill="#16A34A"/>
        <text x="100" y="${100 - Math.max(6, r * sc) - 6}" text-anchor="middle" font-size="11" fill="currentColor">Radius ${r} m</text>`;
    };
    radar(); $('#l-rad').addEventListener('input', radar); $('#l-acc').addEventListener('input', radar);
    $('#l-gps').addEventListener('click', async () => {
      const b = $('#l-gps'); A.busy(b, true, 'Membaca GPS…');
      try { const p = await A.geo.sekali(); $('#l-lat').value = p.lat.toFixed(6); $('#l-lng').value = p.lng.toFixed(6); A.toast(`Lokasi terbaca (akurasi ±${Math.round(p.akurasi)} m). Tekan Simpan.`, p.akurasi > 30 ? 'warn' : 'success'); }
      catch (e) { A.toast('GPS tidak bisa dibaca. Izinkan akses lokasi.', 'error'); } finally { A.busy(b, false); }
    });
    $('#f-lok').addEventListener('submit', async (e) => {
      e.preventDefault();
      const b = $('#l-simpan'); A.busy(b, true, 'Menyimpan…');
      try {
        const d = await A.call('lokasiSimpan', { nama: $('#l-nama').value, lat: $('#l-lat').value, lng: $('#l-lng').value, radius: $('#l-rad').value, maksAkurasi: $('#l-acc').value });
        ubahMaster((mm) => { mm.lokasi = d.lokasi; });
        A.boot.lokasi = { nama: d.lokasi.nama, lat: +d.lokasi.lat, lng: +d.lokasi.lng, radius: d.lokasi.radius, maksAkurasi: d.lokasi.maksAkurasi }; A.put('boot', A.boot);
        A.toast('Lokasi kantor disimpan.', 'success'); tampilLokasi(A.get('masterAdmin'));
      } catch (x) { A.busy(b, false); A.err(x); }
    });
    const formShift = (s) => {
      const sh = A.sheet({
        title: s ? 'Ubah Shift' : 'Tambah Shift',
        body: `<form class="form-grid form-grid-2" novalidate><label class="field span-2"><span>Nama Shift</span><input id="s-nama" value="${esc(s ? s.nama : '')}"></label>
          <label class="field"><span>Jam Masuk</span><input type="time" id="s-masuk" value="${esc(s ? s.masuk : '08:00')}"></label>
          <label class="field"><span>Jam Pulang</span><input type="time" id="s-pulang" value="${esc(s ? s.pulang : '17:00')}"></label>
          <label class="field span-2"><span>Toleransi (menit)</span><input type="number" id="s-tol" min="0" max="120" value="${s ? s.toleransi : 20}"></label></form>`,
        foot: '<button class="btn btn-secondary" data-close>Batal</button><button class="btn btn-primary" id="s-simpan">Simpan</button>'
      });
      sh.$('#s-simpan').addEventListener('click', async () => {
        A.busy(sh.$('#s-simpan'), true);
        try {
          const d = await A.call('shiftSimpan', { id: s && s.id, nama: sh.$('#s-nama').value, masuk: sh.$('#s-masuk').value, pulang: sh.$('#s-pulang').value, toleransi: sh.$('#s-tol').value });
          ubahMaster((mm) => { mm.shift = d.shift; }); sh.close(); tampilLokasi(A.get('masterAdmin')); A.toast('Shift disimpan.', 'success');
          A.segarkanBoot().catch(() => {});
        } catch (x) { A.busy(sh.$('#s-simpan'), false); A.err(x); }
      });
    };
    $('#sh-tambah').addEventListener('click', () => formShift(null));
    el.querySelectorAll('[data-sh]').forEach((b) => b.addEventListener('click', () => formShift(m.shift.find((x) => x.id === b.dataset.sh))));
  }

  // ---------------- Hari Libur ----------------
  const lb = { tahun: null, bulanKal: null };
  P.libur = {
    prefetch() { master().catch(() => {}); },
    render(main) {
      if (!lb.tahun) lb.tahun = A.today().slice(0, 4);
      if (!lb.bulanKal) lb.bulanKal = A.today().slice(0, 7);
      main.innerHTML = head('Hari Libur', 'Libur nasional dan cuti bersama tidak dihitung Alpa') + `<div class="grid grid-2-lg" id="lb-body"></div>`;
      denganMaster(main.querySelector('#lb-body'), tampilLibur);
    }
  };

  function tampilLibur(m) {
    const el = document.getElementById('lb-body'); if (!el) return;
    const y = +A.today().slice(0, 4);
    const list = m.libur.filter((l) => l.tanggal.slice(0, 4) === lb.tahun);
    el.innerHTML = `
      <article class="card card-pad-lg">
        <div class="card-head"><div class="seg" style="width:auto">${[y, y + 1].map((t) => `<button data-th="${t}" aria-pressed="${String(t) === lb.tahun}">${t}</button>`).join('')}</div></div>
        <form class="form-grid form-grid-2" id="f-lb" novalidate style="margin-bottom:16px">
          <label class="field"><span>Tanggal</span><input type="date" id="lb-tgl" value="${A.today()}"></label>
          <label class="field"><span>Sampai (opsional)</span><input type="date" id="lb-sd"></label>
          <label class="field span-2"><span>Keterangan</span><input id="lb-ket" placeholder="mis. Hari Raya Natal" maxlength="80"></label>
          <div class="span-2"><button class="btn btn-primary" id="lb-tambah" type="submit">${ic('plus', 'ic-sm')}Tambah Libur</button></div></form>
        ${list.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>Tanggal</th><th>Keterangan</th><th class="r">Aksi</th></tr></thead><tbody>
          ${list.map((l) => `<tr><td class="tnum">${A.tglPendek(l.tanggal)} <small class="muted">${A.HARI3[A.dow(l.tanggal)]}</small></td><td>${esc(l.ket)}</td><td class="r"><button class="btn-icon danger" data-hapus="${esc(l.tanggal)}" aria-label="Hapus ${esc(l.ket)}">${ic('trash-2', 'ic-sm')}</button></td></tr>`).join('')}
          </tbody></table></div>` : A.kosong('calendar-off', 'Belum ada hari libur ' + lb.tahun, 'Tambahkan libur nasional & cuti bersama.')}
      </article>
      <article class="card card-pad-lg"><div class="month-nav" style="margin-bottom:12px"><button class="btn-icon" data-kal="-1" aria-label="Bulan sebelumnya">${ic('chevron-left')}</button><b>${A.bulanNama(lb.bulanKal)}</b><button class="btn-icon" data-kal="1" aria-label="Bulan berikutnya">${ic('chevron-right')}</button></div>
        <div class="cal">${kalender(lb.bulanKal, m)}</div>
        <p class="t-cap" style="margin-top:12px"><span class="pill pill-alpa">Merah</span> = hari libur · abu-abu = bukan hari kerja</p></article>`;
    el.querySelectorAll('[data-th]').forEach((b) => b.addEventListener('click', () => { lb.tahun = b.dataset.th; tampilLibur(A.get('masterAdmin')); }));
    el.querySelectorAll('[data-kal]').forEach((b) => b.addEventListener('click', () => { lb.bulanKal = A.addMonths(lb.bulanKal, +b.dataset.kal); tampilLibur(A.get('masterAdmin')); }));
    el.querySelector('#f-lb').addEventListener('submit', async (e) => {
      e.preventDefault();
      const a = el.querySelector('#lb-tgl').value, b = el.querySelector('#lb-sd').value || a, ket = el.querySelector('#lb-ket').value.trim() || 'Libur';
      if (!a || b < a) return A.toast('Rentang tanggal tidak valid.', 'warn');
      const daftar = []; let d = a; while (d <= b && daftar.length < 31) { daftar.push({ tanggal: d, ket }); d = A.addDays(d, 1); }
      const btn = el.querySelector('#lb-tambah'); A.busy(btn, true);
      try {
        const r = await A.call('liburTambah', { daftar });
        ubahMaster((mm) => { mm.libur = r.libur; }); lb.tahun = a.slice(0, 4); lb.bulanKal = a.slice(0, 7);
        A.boot.libur = r.libur.map((l) => ({ tanggal: l.tanggal, ket: l.ket })); A.put('boot', A.boot);
        tampilLibur(A.get('masterAdmin')); A.toast(r.ditambah ? `${r.ditambah} hari libur ditambahkan.` : 'Tanggal sudah terdaftar.', r.ditambah ? 'success' : 'info');
        A.invalidate('dashboard');
      } catch (x) { A.busy(btn, false); A.err(x); }
    });
    el.querySelectorAll('[data-hapus]').forEach((b) => b.addEventListener('click', async () => {
      const t = b.dataset.hapus;
      if (!(await A.confirm({ title: 'Hapus hari libur?', message: `${A.tglPanjang(t)} akan menjadi hari kerja biasa.`, ok: 'Hapus', danger: true }))) return;
      ubahMaster((mm) => { mm.libur = mm.libur.filter((l) => l.tanggal !== t); }); tampilLibur(A.get('masterAdmin')); // optimistis
      try { const r = await A.call('liburHapus', { tanggal: t }); ubahMaster((mm) => { mm.libur = r.libur; }); A.boot.libur = r.libur; A.put('boot', A.boot); A.invalidate('dashboard'); }
      catch (x) { A.err(x); masterSegar().then(() => tampilLibur(A.get('masterAdmin'))).catch(() => {}); }
    }));
  }

  function kalender(ym, m) {
    const hk = String(m.pengaturan.HariKerja || '1,2,3,4,5').split(',').map(Number);
    const off = new Set(m.libur.map((l) => l.tanggal));
    const first = ym + '-01', lead = A.dow(first);
    let out = A.HARI3.map((h) => `<div class="h">${h}</div>`).join('') + '<div></div>'.repeat(lead);
    for (let d = first; d.slice(0, 7) === ym; d = A.addDays(d, 1)) {
      const nama = (m.libur.find((l) => l.tanggal === d) || {}).ket;
      out += `<div class="d ${off.has(d) ? 'off' : ''} ${!hk.includes(A.dow(d)) ? 'we' : ''} ${d === A.today() ? 'now' : ''}" ${nama ? `title="${esc(nama)}"` : ''}>${+d.slice(8)}</div>`;
    }
    return out;
  }

  // ---------------- Pengaturan ----------------
  P.pengaturan = {
    prefetch() { master().catch(() => {}); },
    render(main) {
      main.innerHTML = head('Pengaturan', 'Perusahaan, notifikasi email, dan aturan kerja') + `<div id="pg-body"></div>`;
      denganMaster(main.querySelector('#pg-body'), tampilPengaturan);
    }
  };

  function tampilPengaturan(m) {
    const el = document.getElementById('pg-body'); if (!el) return;
    const p = m.pengaturan, hk = String(p.HariKerja || '').split(',');
    el.innerHTML = `<form class="grid grid-2-lg" id="f-pg" novalidate>
      <article class="card card-pad-lg stack-lg"><h3 class="t-h3">Perusahaan</h3>
        <label class="field"><span>Nama Perusahaan</span><input id="p-nama" value="${esc(p.NamaPerusahaan)}"></label>
        <label class="field"><span>Alamat (untuk kop PDF)</span><input id="p-alamat" value="${esc(p.AlamatPerusahaan)}"></label>
        <label class="field"><span>URL Logo (opsional)</span><input id="p-logo" value="${esc(p.LogoURL)}" placeholder="https://…/logo.png"></label></article>
      <article class="card card-pad-lg stack-lg"><h3 class="t-h3">Notifikasi Email</h3>
        <div class="alert alert-info">${ic('mail')}<span>Sisa kuota email hari ini: <b class="tnum">${m.kuotaEmail >= 0 ? m.kuotaEmail : '—'}</b></span></div>
        <label class="field"><span>Email Pemilik</span><input id="p-email" type="email" value="${esc(p.EmailPemilik)}" placeholder="pisahkan koma untuk lebih dari satu"></label>
        <label class="field"><span>Jam Kirim Ringkasan Harian</span><input id="p-jam" type="time" value="${esc(p.JamRingkasan)}"></label>
        <div class="row-between"><span class="t-body">Kirim rekap PDF bulanan tiap tanggal 1</span><label class="switch"><input type="checkbox" id="p-rekap" ${p.KirimRekapBulanan === 'Ya' ? 'checked' : ''} aria-label="Kirim rekap bulanan"><span></span></label></div></article>
      <article class="card card-pad-lg stack-lg"><h3 class="t-h3">Aturan Kerja</h3>
        <div class="field"><span class="field-label">Hari kerja</span><div class="daypick">${[1, 2, 3, 4, 5, 6, 0].map((d) => `<label><input type="checkbox" name="hk" value="${d}" ${hk.includes(String(d)) ? 'checked' : ''}><span>${A.HARI3[d]}</span></label>`).join('')}</div></div>
        <label class="field"><span>Jatah cuti default per tahun</span><input id="p-cuti" type="number" min="0" max="60" value="${esc(p.JatahCutiDefault)}"></label>
        <div class="row-between"><div><span class="t-body" style="font-weight:500">Wajib selfie saat absen</span><br><small class="t-cap">Foto kamera depan (~100 KB) disimpan di Drive</small></div><label class="switch"><input type="checkbox" id="p-selfie" ${p.WajibSelfie === 'Ya' ? 'checked' : ''} aria-label="Wajib selfie"><span></span></label></div></article>
      <article class="card card-pad-lg stack-lg" style="align-self:start"><h3 class="t-h3">Simpan</h3><p class="t-body muted">Perubahan berlaku untuk semua pengguna. Hari kerja memengaruhi penandaan Alpa dan perhitungan rekap.</p>
        <button class="btn btn-primary" id="p-simpan" type="submit">Simpan Pengaturan</button></article>
    </form>
    <article class="card card-pad-lg stack-lg" style="margin-top:16px"><div><h3 class="t-h3">Migrasi Data dari Spreadsheet Lama</h3>
      <p class="t-body muted">Salin data dari aplikasi/spreadsheet lama di akun Google yang sama. Spreadsheet lama hanya dibaca. Aman diulang (tidak membuat data ganda) — jalankan lagi sesaat sebelum pindah untuk menangkap data terbaru.</p></div>
      <label class="field"><span>ID atau URL spreadsheet lama</span><input id="mg-src" placeholder="https://docs.google.com/spreadsheets/d/…"></label>
      <div class="row wrap"><button class="btn btn-secondary" id="mg-pindai">${ic('scan-search', 'ic-sm')}Pindai (uji coba)</button><button class="btn btn-primary" id="mg-jalan" disabled>${ic('database', 'ic-sm')}Jalankan migrasi</button></div>
      <div id="mg-hasil"></div></article>`;
    const $ = (s) => el.querySelector(s);
    $('#f-pg').addEventListener('submit', async (e) => {
      e.preventDefault();
      const hari = Array.from(el.querySelectorAll('[name=hk]:checked')).map((x) => x.value).join(',');
      if (!hari) return A.toast('Pilih minimal satu hari kerja.', 'warn');
      const b = $('#p-simpan'); A.busy(b, true, 'Menyimpan…');
      try {
        const d = await A.call('pengaturanSimpan', { pengaturan: { NamaPerusahaan: $('#p-nama').value, AlamatPerusahaan: $('#p-alamat').value, LogoURL: $('#p-logo').value,
          EmailPemilik: $('#p-email').value, JamRingkasan: $('#p-jam').value, KirimRekapBulanan: $('#p-rekap').checked ? 'Ya' : 'Tidak',
          HariKerja: hari, JatahCutiDefault: $('#p-cuti').value, WajibSelfie: $('#p-selfie').checked ? 'Ya' : 'Tidak' } });
        ubahMaster((mm) => { mm.pengaturan = d.pengaturan; });
        Object.keys(A.boot.pengaturan).forEach((k) => { if (d.pengaturan[k] !== undefined) A.boot.pengaturan[k] = d.pengaturan[k]; }); A.put('boot', A.boot);
        A.LS.set('company', d.pengaturan.NamaPerusahaan);
        A.invalidate('dashboard'); A.busy(b, false); A.toast('Pengaturan disimpan.', 'success');
      } catch (x) { A.busy(b, false); A.err(x); }
    });
    let hasilPindai = null;
    const tabelHasil = (r) => `<div class="table-wrap"><table class="tbl compact"><thead><tr><th>Sheet</th><th class="r">Sumber</th><th class="r">Tambah</th><th class="r">Ubah</th><th class="r">Lewati</th></tr></thead><tbody>
      ${r.map((h) => `<tr><td>${esc(h.sheet)}</td>${h.catatan ? `<td colspan="4" class="muted">${esc(h.catatan)}</td>` : `<td class="r">${h.sumber}</td><td class="r">${h.tambah}</td><td class="r">${h.ubah}</td><td class="r">${h.lewati}</td>`}</tr>`).join('')}</tbody></table></div>`;
    $('#mg-src').addEventListener('input', () => { $('#mg-jalan').disabled = true; hasilPindai = null; });
    $('#mg-pindai').addEventListener('click', async () => {
      const src = $('#mg-src').value.trim(); if (!src) return A.toast('Isi ID/URL spreadsheet lama.', 'warn');
      const b = $('#mg-pindai'); A.busy(b, true, 'Memindai…');
      try { hasilPindai = await A.call('migrasi', { sumber: src, mode: 'pindai' }, { timeout: 300000 });
        $('#mg-hasil').innerHTML = `<p class="t-body">Sumber: <b>${esc(hasilPindai.sumber)}</b> (uji coba — belum ada yang ditulis)</p>` + tabelHasil(hasilPindai.hasil);
        $('#mg-jalan').disabled = false;
      } catch (x) { A.err(x); } finally { A.busy(b, false); }
    });
    $('#mg-jalan').addEventListener('click', async () => {
      if (!hasilPindai) return;
      if (!(await A.confirm({ title: 'Jalankan migrasi?', message: 'Data akan disalin ke spreadsheet aplikasi ini per sheet. Data yang sudah ada tidak digandakan.', ok: 'Jalankan', icon: 'database' }))) return;
      const b = $('#mg-jalan'); const hasil = [];
      // Per sheet agar tidak melewati batas 6 menit eksekusi GAS
      for (const sheet of hasilPindai.sheets) {
        A.busy(b, true, 'Migrasi ' + sheet + '…');
        try { const r = await A.call('migrasi', { sumber: $('#mg-src').value.trim(), mode: 'jalankan', sheet }, { timeout: 330000 }); hasil.push(...r.hasil); $('#mg-hasil').innerHTML = tabelHasil(hasil); }
        catch (x) { A.err(x); break; }
      }
      A.busy(b, false); A.toast('Migrasi selesai.', 'success');
      A.store.ts = {}; masterSegar().catch(() => {});
    });
  }

  // ---------------- Log Aktivitas ----------------
  const lg = { f: 'Semua', cari: '' };
  P.log = {
    prefetch() { A.swr('logList', 'logList', {}, 30000).catch(() => {}); },
    render(main) {
      main.innerHTML = head('Log Aktivitas', '300 aktivitas terakhir: login, absen, koreksi, persetujuan') + `
        <div class="toolbar"><div class="chips" id="lg-chips">${['Semua', 'Login', 'Absen', 'Izin', 'Koreksi', 'Ditolak'].map((f) => `<button class="chip" data-f="${f}" aria-pressed="${f === lg.f}">${f}</button>`).join('')}</div>
          <div class="search">${ic('search')}<input id="lg-cari" placeholder="Cari pengguna/detail…" value="${esc(lg.cari)}" aria-label="Cari log"></div></div>
        <div id="lg-body">${A.skeleton(6)}</div>`;
      main.querySelector('#lg-chips').addEventListener('click', (e) => { const b = e.target.closest('[data-f]'); if (!b) return; lg.f = b.dataset.f; main.querySelectorAll('#lg-chips .chip').forEach((c) => c.setAttribute('aria-pressed', c.dataset.f === lg.f)); tampilLog(); });
      main.querySelector('#lg-cari').addEventListener('input', A.debounce((e) => { lg.cari = e.target.value; tampilLog(); }, 120));
      if (A.get('logList')) tampilLog();
      A.refresh('logList', 'logList').then(() => A.isCurrent() && tampilLog()).catch(A.err);
    }
  };

  function tampilLog() {
    const el = document.getElementById('lg-body'), d = A.get('logList'); if (!el || !d) return;
    const q = lg.cari.trim().toLowerCase();
    const list = d.list.filter((l) => {
      const a = l.aksi.toLowerCase();
      if (lg.f === 'Login' && !a.includes('login')) return false;
      if (lg.f === 'Absen' && !a.startsWith('absen')) return false;
      if (lg.f === 'Izin' && !a.includes('izin') && !a.startsWith('ajukan')) return false;
      if (lg.f === 'Koreksi' && !a.includes('koreksi')) return false;
      if (lg.f === 'Ditolak' && !a.includes('ditolak') && !a.includes('gagal') && !a.includes('dikunci')) return false;
      return !q || (l.id + ' ' + l.nama + ' ' + l.aksi + ' ' + l.detail).toLowerCase().includes(q);
    });
    if (!list.length) { el.innerHTML = `<div class="card">${A.kosong('history', 'Tidak ada log', '')}</div>`; return; }
    const warna = (a) => /ditolak|gagal|dikunci/i.test(a) ? 'alpa' : /koreksi|reset/i.test(a) ? 'terlambat' : /setujui|login|absen masuk|absen pulang/i.test(a) ? 'hadir' : 'libur';
    el.innerHTML = `<div class="table-wrap"><table class="tbl compact"><thead><tr><th>Waktu</th><th>Pengguna</th><th>Aksi</th><th>Detail</th></tr></thead><tbody>
      ${list.slice(0, 300).map((l) => `<tr><td class="tnum">${esc(l.waktu.slice(5, 16).replace('-', '/'))}</td><td>${esc(l.id)}${l.nama ? ` · ${esc(l.nama.split(' ')[0])}` : ''}</td>
        <td><span class="pill pill-${warna(l.aksi)}">${esc(l.aksi)}</span></td><td style="white-space:normal;min-width:220px">${esc(l.detail)}</td></tr>`).join('')}</tbody></table></div>`;
  }
})();
