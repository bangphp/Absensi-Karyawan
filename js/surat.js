/* =============================================================
 * surat.js — Mesin surat izin dari template buatan kantor sendiri
 *
 * Sintaks template (HTML):
 *   {{NAMA}}                       nilai
 *   {{NAMA|kapital}}               pengubah: kapital, kecil, judul, angka (tanggal dd/mm/yyyy)
 *   {{KOTA|bawaan:Jakarta}}        nilai cadangan bila kosong
 *   {{?CATATAN}} ... {{/CATATAN}}  tampil hanya bila CATATAN terisi
 *   {{?JENIS=Cuti}} ... {{/JENIS}} tampil bila sama; {{?STATUS!=Disetujui}} bila berbeda
 *
 * Semua dirender di browser → live preview instan, tanpa panggilan server.
 * ============================================================= */
(function () {
  'use strict';
  const A = window.A;
  const { esc, ic } = A;

  // ---------- Daftar placeholder (untuk panel editor) ----------
  const DAFTAR = [
    ['Surat', [
      ['NOMOR', 'Nomor surat (terbit saat disetujui)'], ['TANGGAL_SURAT', 'Tanggal pengajuan'], ['TANGGAL_CETAK', 'Tanggal hari ini'],
      ['KOTA', 'Kota perusahaan'], ['ID_PENGAJUAN', 'ID pengajuan']]],
    ['Perusahaan', [['PERUSAHAAN', 'Nama perusahaan'], ['ALAMAT_PERUSAHAAN', 'Alamat'], ['LOGO', 'Logo (gambar)']]],
    ['Karyawan', [['NAMA', 'Nama'], ['ID_KARYAWAN', 'ID karyawan'], ['JABATAN', 'Jabatan'], ['ATASAN', 'Nama atasan'], ['ATASAN_JABATAN', 'Jabatan atasan']]],
    ['Pengajuan', [
      ['JENIS', 'Sakit / Izin / Cuti / Izin Jam'], ['TANGGAL_MULAI', 'Tanggal mulai'], ['TANGGAL_SELESAI', 'Tanggal selesai'],
      ['RENTANG_TANGGAL', 'mis. 16 s.d. 17 Desember 2026'], ['JUMLAH_HARI', 'Jumlah hari kerja'], ['JAM_MULAI', 'Jam mulai (Izin Jam)'],
      ['JAM_SELESAI', 'Jam selesai (Izin Jam)'], ['ALASAN', 'Alasan'], ['SISA_CUTI', 'Sisa cuti (hari)'], ['JATAH_CUTI', 'Jatah cuti (hari)']]],
    ['Persetujuan', [
      ['STATUS', 'Menunggu / Disetujui / Ditolak'], ['DIPROSES_OLEH', 'Nama penyetuju'], ['DIPROSES_JABATAN', 'Jabatan penyetuju'],
      ['TANGGAL_KEPUTUSAN', 'Tanggal keputusan'], ['CATATAN', 'Catatan atasan'], ['TTD_PERSETUJUAN', 'Cap persetujuan elektronik']]]
  ];
  const KUNCI_HTML = { LOGO: 1, TTD_PERSETUJUAN: 1 };
  const SEMUA_KUNCI = new Set(DAFTAR.flatMap(([, xs]) => xs.map((x) => x[0])));

  // ---------- Penyaring HTML (allowlist) ----------
  const TAG_OK = new Set(['P', 'BR', 'B', 'STRONG', 'I', 'EM', 'U', 'S', 'STRIKE', 'H1', 'H2', 'H3', 'H4', 'UL', 'OL', 'LI', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TD', 'TH',
    'DIV', 'SPAN', 'IMG', 'HR', 'BLOCKQUOTE', 'SUB', 'SUP', 'FONT', 'SMALL', 'COLGROUP', 'COL']);
  const TAG_BUANG = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'LINK', 'META', 'FORM', 'INPUT', 'BUTTON', 'TEXTAREA', 'SELECT', 'SVG', 'MATH', 'BASE', 'TEMPLATE', 'NOSCRIPT']);
  const ATTR_OK = new Set(['style', 'colspan', 'rowspan', 'src', 'alt', 'width', 'height', 'align', 'color', 'size', 'face', 'span']);
  const CSS_OK = /^(text-align|width|min-width|max-width|height|max-height|font-size|font-weight|font-style|font-family|text-decoration|text-indent|text-transform|margin(-\w+)?|padding(-\w+)?|border(-\w+)*|color|background-color|line-height|letter-spacing|vertical-align|white-space|float|display)$/;

  function bersih(html) {
    const doc = new DOMParser().parseFromString('<div id="r">' + String(html || '') + '</div>', 'text/html');
    const root = doc.getElementById('r');
    (function jalan(el) {
      [...el.children].forEach((c) => {
        if (TAG_BUANG.has(c.tagName)) { c.remove(); return; }
        jalan(c);
        if (!TAG_OK.has(c.tagName)) { c.replaceWith(...c.childNodes); return; }
        [...c.attributes].forEach((a) => {
          const n = a.name.toLowerCase();
          if (!ATTR_OK.has(n)) return c.removeAttribute(a.name);
          if (n === 'src' && !/^(https:\/\/|data:image\/(png|jpe?g|gif|webp);)/i.test(a.value.trim())) c.removeAttribute(a.name);
          if (n === 'style') {
            const ok = a.value.split(';').map((d) => d.trim()).filter((d) => {
              const i = d.indexOf(':'); if (i < 1) return false;
              const p = d.slice(0, i).trim().toLowerCase(), v = d.slice(i + 1);
              return CSS_OK.test(p) && !/url\s*\(|expression|javascript:/i.test(v);
            });
            if (ok.length) c.setAttribute('style', ok.join('; ')); else c.removeAttribute('style');
          }
        });
      });
    })(root);
    return root.innerHTML;
  }

  // ---------- Data dari pengajuan ----------
  const rentang = (a, b) => {
    if (!a) return '';
    if (!b || a === b) return A.tglSedang(a);
    if (a.slice(0, 7) === b.slice(0, 7)) return `${+a.slice(8)} s.d. ${A.tglSedang(b)}`;
    return `${A.tglSedang(a)} s.d. ${A.tglSedang(b)}`;
  };

  function data(z, ekstra) {
    const p = (A.boot && A.boot.pengaturan) || {};
    const x = Object.assign({}, z, ekstra || {});
    const st = x.status || 'Menunggu';
    const tglKep = x.diprosesPada ? String(x.diprosesPada).slice(0, 10) : '';
    const cuti = x.cuti || {};
    return {
      NOMOR: x.nomor || (st === 'Disetujui' ? '-' : '(terbit setelah disetujui)'),
      TANGGAL_SURAT: A.tglSedang(x.diajukan ? String(x.diajukan).slice(0, 10) : A.today()),
      TANGGAL_CETAK: A.tglSedang(A.today()),
      KOTA: p.KotaPerusahaan || '', ID_PENGAJUAN: x.id || '',
      PERUSAHAAN: p.NamaPerusahaan || '', ALAMAT_PERUSAHAAN: p.AlamatPerusahaan || '',
      LOGO: p.LogoURL && /^https:\/\//i.test(p.LogoURL) ? `<img src="${esc(p.LogoURL)}" alt="Logo" style="max-height:70px">` : '',
      NAMA: x.nama || '', ID_KARYAWAN: x.idKaryawan || '', JABATAN: x.jabatan || '',
      ATASAN: x.atasan || '', ATASAN_JABATAN: x.atasanJabatan || '',
      JENIS: x.jenis || '', TANGGAL_MULAI: A.tglSedang(x.mulai), TANGGAL_SELESAI: A.tglSedang(x.selesai || x.mulai),
      RENTANG_TANGGAL: rentang(x.mulai, x.selesai), JUMLAH_HARI: x.hari != null && x.hari !== '' ? String(x.hari) : '',
      JAM_MULAI: x.jamMulai ? A.jam(x.jamMulai) : '', JAM_SELESAI: x.jamSelesai ? A.jam(x.jamSelesai) : '',
      ALASAN: x.alasan || '', SISA_CUTI: cuti.sisa != null ? String(cuti.sisa) : '', JATAH_CUTI: cuti.jatah != null ? String(cuti.jatah) : '',
      STATUS: st, DIPROSES_OLEH: st !== 'Menunggu' ? x.diprosesOleh || '' : '', DIPROSES_JABATAN: st !== 'Menunggu' ? x.diprosesJabatan || '' : '',
      TANGGAL_KEPUTUSAN: A.tglSedang(tglKep), CATATAN: x.catatan || '',
      TTD_PERSETUJUAN: st === 'Disetujui'
        ? `<div class="cap-ttd ok">&#10003; DISETUJUI<br><small>secara elektronik · ${esc(A.tglPendek(tglKep))}${x.diprosesPada ? ' ' + esc(String(x.diprosesPada).slice(11, 16)) : ''}</small></div>`
        : st === 'Ditolak' ? '<div class="cap-ttd no">DITOLAK</div>' : '<div style="height:64px"></div>'
    };
  }

  // ---------- Render ----------
  const ubah = (v, mods) => {
    let out = v;
    mods.forEach((m) => {
      const [nama, ...arg] = m.split(':'); const a = arg.join(':');
      const n = nama.trim().toLowerCase();
      if (n === 'bawaan' && !String(out).trim()) out = a;
      else if (n === 'kapital') out = String(out).toUpperCase();
      else if (n === 'kecil') out = String(out).toLowerCase();
      else if (n === 'judul') out = String(out).toLowerCase().replace(/(^|\s)\S/g, (s) => s.toUpperCase());
    });
    return out;
  };
  const BLN = { januari: 1, februari: 2, maret: 3, april: 4, mei: 5, juni: 6, juli: 7, agustus: 8, september: 9, oktober: 10, november: 11, desember: 12 };
  const keAngka = (s) => { const m = String(s).match(/^(\d{1,2}) (\w+) (\d{4})$/); return m && BLN[m[2].toLowerCase()] ? `${m[1].padStart(2, '0')}/${String(BLN[m[2].toLowerCase()]).padStart(2, '0')}/${m[3]}` : s; };

  /** opt.tandai: true → placeholder tak dikenal disorot (mode editor). */
  function render(isi, d, opt) {
    opt = opt || {};
    let h = bersih(isi);
    // Rapikan token yang terpecah tag/entitas oleh editor
    h = h.replace(/\{\{([\s\S]*?)\}\}/g, (m, inner) => '{{' + inner.replace(/<[^>]*>/g, '').replace(/&nbsp;|\u00a0/g, ' ')
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim() + '}}');
    // Blok bersyarat (diulang agar blok bersarang ikut diproses)
    const reBlok = /\{\{\?\s*([A-Z_]+)\s*(?:(!=|=)\s*([^}]*?))?\s*\}\}([\s\S]*?)\{\{\/\s*\1\s*\}\}/g;
    for (let i = 0; i < 8 && reBlok.test(h); i++) {
      reBlok.lastIndex = 0;
      h = h.replace(reBlok, (m, k, op, nilai, isiBlok) => {
        const v = String(d[k] == null ? '' : d[k]).replace(/<[^>]*>/g, '').trim();
        const ok = op === '=' ? v.toLowerCase() === String(nilai).trim().toLowerCase()
          : op === '!=' ? v.toLowerCase() !== String(nilai).trim().toLowerCase()
          : !!v && !(k === 'TTD_PERSETUJUAN' && d.STATUS === 'Menunggu');
        return ok ? isiBlok : '';
      });
    }
    // Nilai
    h = h.replace(/\{\{\s*([A-Za-z_]+)\s*((?:\|[^}]*)?)\}\}/g, (m, k, modStr) => {
      const key = k.toUpperCase();
      if (!SEMUA_KUNCI.has(key)) return opt.tandai ? `<mark class="ph-asing" title="Placeholder tidak dikenal">${esc(m)}</mark>` : '';
      const mods = modStr ? modStr.split('|').slice(1) : [];
      let v = d[key] == null ? '' : String(d[key]);
      if (KUNCI_HTML[key]) return v || ubah('', mods);
      if (mods.some((x) => x.trim().toLowerCase() === 'angka')) v = keAngka(v);
      return esc(ubah(v, mods)).replace(/\n/g, '<br>');
    });
    return h;
  }

  // ---------- Pilih template ----------
  const daftarTemplate = () => (A.boot && A.boot.templateSurat) || [];
  function pilihan(jenis, list) {
    list = (list || daftarTemplate()).filter((t) => t.aktif !== false);
    return list.filter((t) => t.jenis === jenis).concat(list.filter((t) => t.jenis === 'Semua'));
  }

  // ---------- Contoh data (editor) ----------
  function contoh(jenis) {
    const me = A.me || {};
    const t = A.today();
    const z = {
      id: 'IZ-CONTOH', idKaryawan: 'K007', nama: 'Rina Kartika', jabatan: 'Staf Administrasi', atasan: 'Sari Dewi', atasanJabatan: 'Kepala Gudang',
      jenis: jenis || 'Cuti', mulai: A.addDays(t, 3), hari: 3, alasan: 'Menghadiri pernikahan saudara kandung di luar kota.',
      status: 'Disetujui', diprosesOleh: me.nama || 'Sari Dewi', diprosesJabatan: me.jabatan || 'Kepala Gudang', diprosesPada: t + ' 10:15:00',
      diajukan: t + ' 08:00:00', nomor: '012/SI/' + ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'][+t.slice(5, 7) - 1] + '/' + t.slice(0, 4),
      catatan: '', cuti: { jatah: 12, sisa: 7 }
    };
    z.selesai = A.addDays(z.mulai, 2);
    if (z.jenis === 'Izin Jam') Object.assign(z, { selesai: z.mulai, hari: 0, jamMulai: '13:00', jamSelesai: '15:00', alasan: 'Mengurus perpanjangan SIM.' });
    if (z.jenis === 'Sakit') Object.assign(z, { mulai: t, selesai: A.addDays(t, 1), hari: 2, alasan: 'Demam tinggi, disarankan istirahat oleh dokter.' });
    if (z.jenis === 'Izin') Object.assign(z, { selesai: z.mulai, hari: 1, alasan: 'Mengurus dokumen kependudukan di kantor kecamatan.' });
    return z;
  }

  // ---------- Kertas A4 yang menyesuaikan lebar layar ----------
  const LEBAR_A4 = 794; // 210 mm @ 96 dpi
  function pasangSkala(bingkai) {
    const kertas = bingkai.querySelector('.kertas');
    const atur = () => {
      const w = bingkai.clientWidth; if (!w) return;
      const s = Math.min(1, (w - 2) / LEBAR_A4);
      kertas.style.transform = `scale(${s})`;
      bingkai.style.height = Math.ceil(kertas.offsetHeight * s) + 'px';
    };
    const ro = new ResizeObserver(atur); ro.observe(bingkai); ro.observe(kertas);
    atur();
    return atur;
  }
  const bingkaiHtml = (isiHtml) => `<div class="kertas-bingkai"><div class="kertas">${isiHtml}</div></div>`;

  // ---------- Cetak / simpan PDF ----------
  function cetak(html, judul) {
    const area = document.getElementById('print-area');
    area.className = 'surat';
    area.innerHTML = `<div class="kertas cetak">${html}</div>`;
    const t0 = document.title; if (judul) document.title = judul;
    const pulih = () => { area.className = ''; area.innerHTML = ''; document.title = t0; window.removeEventListener('afterprint', pulih); };
    window.addEventListener('afterprint', pulih);
    setTimeout(() => window.print(), 60);
  }

  // ---------- Lembar "Surat" untuk satu pengajuan ----------
  function buka(z, ekstra) {
    const opsi = pilihan(z.jenis);
    if (!opsi.length) {
      return A.toast(A.isAdmin() ? 'Belum ada template surat aktif. Buat di menu Template Surat.' : 'Template surat belum disiapkan Admin.', 'warn');
    }
    const d = data(z, ekstra);
    let pilih = opsi[0];
    const namaFile = `Surat ${z.jenis} - ${z.nama || ''} - ${z.mulai || ''}`.trim();
    A.sheet({
      title: 'Surat ' + z.jenis, wide: true,
      body: `${opsi.length > 1 ? `<label class="field"><span>Template</span><select class="input" id="sr-tpl">${opsi.map((t, i) => `<option value="${i}">${esc(t.nama)}</option>`).join('')}</select></label>` : ''}
        ${z.status === 'Menunggu' ? `<div class="note">${ic('info', 'ic-sm')}Pengajuan masih menunggu persetujuan. Nomor surat & cap persetujuan muncul setelah disetujui.</div>` : ''}
        <div id="sr-prev">${bingkaiHtml(render(pilih.isi, d))}</div>`,
      foot: `<button class="btn btn-secondary" data-close>Tutup</button><button class="btn btn-primary" id="sr-cetak">${ic('printer', 'ic-sm')}Cetak / PDF</button>`,
      onOpen(w) {
        const atur = pasangSkala(w.$('.kertas-bingkai'));
        const sel = w.$('#sr-tpl');
        if (sel) sel.addEventListener('change', () => { pilih = opsi[+sel.value]; w.$('.kertas').innerHTML = render(pilih.isi, d); atur(); });
        w.$('#sr-cetak').addEventListener('click', () => cetak(render(pilih.isi, d), namaFile));
      }
    });
  }

  A.surat = { DAFTAR, bersih, render, data, contoh, pilihan, pasangSkala, bingkaiHtml, cetak, buka };
})();
