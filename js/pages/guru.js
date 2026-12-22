/**
 * Dashboard Guru (G1 - G7, Layar QR 30 detik khusus)
 */
(function (global) {
  'use strict';

  var qrIntervalId = null;

  function clearQrTimer() {
    if (qrIntervalId) {
      clearInterval(qrIntervalId);
      qrIntervalId = null;
    }
  }

  function statusBadgeClass(status) {
    var s = String(status || '').toLowerCase();
    if (s === 'hadir') return 'badge badge-hadir';
    if (s === 'terlambat') return 'badge badge-terlambat';
    if (s === 'izin' || s === 'sakit') return 'badge badge-izin';
    if (s === 'alpa') return 'badge badge-alpa';
    return 'badge badge-menunggu';
  }

  function parseProgramBatch(kelasStr) {
    var raw = String(kelasStr || '').trim();
    if (!raw) return { program: '', batch: '' };
    var parts = raw.split(/\s*\/\s*/);
    return {
      program: parts[0] || '',
      batch: parts.length > 1 ? parts.slice(1).join(' / ') : ''
    };
  }

  function collectProgramBatchOptions(students) {
    var programs = [];
    var batches = ['Batch 1', 'Batch 2', 'Batch 3', 'Batch 4', 'Batch 5'];
    (students || []).forEach(function (st) {
      var parsed = parseProgramBatch(st.kelas);
      if (parsed.program && programs.indexOf(parsed.program) === -1) {
        programs.push(parsed.program);
      }
      if (parsed.batch && batches.indexOf(parsed.batch) === -1) {
        batches.push(parsed.batch);
      }
    });
    return { programs: programs, batches: batches };
  }

  function matchesProgramBatch(kelasStr, filterProgram, filterBatch) {
    var parsed = parseProgramBatch(kelasStr);
    if (filterProgram && filterProgram !== 'ALL' && parsed.program !== filterProgram) {
      return false;
    }
    if (filterBatch && filterBatch !== 'ALL') {
      if (filterBatch === 'NONE') return !parsed.batch;
      if (parsed.batch !== filterBatch) return false;
    }
    return true;
  }

  function requestBrowserLocation() {
    return new Promise(function (resolve, reject) {
      if (!global.navigator || !global.navigator.geolocation) {
        reject(new Error('Browser tidak mendukung GPS / Geolocation.'));
        return;
      }
      global.navigator.geolocation.getCurrentPosition(
        function (pos) {
          resolve({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude
          });
        },
        function (err) {
          var msg = 'Gagal mengambil lokasi GPS.';
          if (err && err.code === 1) msg = 'Izin lokasi ditolak. Aktifkan izin lokasi di browser.';
          else if (err && err.code === 2) msg = 'Lokasi tidak tersedia.';
          else if (err && err.code === 3) msg = 'Permintaan lokasi habis waktu.';
          reject(new Error(msg));
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
      );
    });
  }

  function renderQrCodeInto(el, text) {
    if (!el) return;
    if (typeof global.qrcode === 'function') {
      var qr = global.qrcode(0, 'M');
      qr.addData(text);
      qr.make();
      el.innerHTML = qr.createSvgTag({ cellSize: 7, margin: 2 });
      var svg = el.querySelector('svg');
      if (svg) {
        svg.style.width = 'min(260px, 70vw)';
        svg.style.height = 'auto';
        svg.style.display = 'block';
        svg.style.margin = '0 auto';
      }
    } else {
      el.innerHTML =
        '<div class="alert alert-warning" style="margin:0;">Library QR belum termuat. Kode: <code>' +
        text +
        '</code></div>';
    }
  }

  function openCorrectionModal(app, teacherId, student, todayDate, onSaved) {
    var backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    var currentStatus = student.attendance ? student.attendance.status : 'Belum Absen';

    backdrop.innerHTML =
      '<div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="modal-koreksi-title">' +
      '  <h3 id="modal-koreksi-title" class="card-title" style="margin-top:0;">Koreksi Status Siswa</h3>' +
      '  <p class="muted" style="margin-top:0;">' +
      app.escapeHtml(student.name) +
      ' (' +
      app.escapeHtml(student.id) +
      ') · Status saat ini: <strong>' +
      app.escapeHtml(currentStatus) +
      '</strong></p>' +
      '  <div id="koreksi-err" class="alert alert-error" style="display:none;"></div>' +
      '  <form id="koreksi-form">' +
      '    <div class="form-group">' +
      '      <label class="form-label" for="koreksi-status">Status Baru</label>' +
      '      <select id="koreksi-status" class="form-control">' +
      '        <option value="Hadir">Hadir</option>' +
      '        <option value="Terlambat">Terlambat</option>' +
      '        <option value="Izin">Izin</option>' +
      '        <option value="Sakit">Sakit</option>' +
      '        <option value="Alpa">Alpa</option>' +
      '      </select>' +
      '    </div>' +
      '    <div class="form-group">' +
      '      <label class="form-label" for="koreksi-reason">Alasan Koreksi (Wajib)</label>' +
      '      <textarea id="koreksi-reason" class="form-control" rows="3" placeholder="Contoh: HP siswa bermasalah saat pindai QR" required></textarea>' +
      '    </div>' +
      '    <div style="display:flex;gap:8px;justify-content:flex-end;">' +
      '      <button type="button" id="btn-cancel-koreksi" class="btn btn-outline">Batal</button>' +
      '      <button type="submit" class="btn btn-primary">Simpan Koreksi</button>' +
      '    </div>' +
      '  </form>' +
      '</div>';

    document.body.appendChild(backdrop);

    function closeModal() {
      if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
    }

    document.getElementById('btn-cancel-koreksi').addEventListener('click', closeModal);
    backdrop.addEventListener('click', function (e) {
      if (e.target === backdrop) closeModal();
    });

    document.getElementById('koreksi-form').addEventListener('submit', async function (e) {
      e.preventDefault();
      var errEl = document.getElementById('koreksi-err');
      errEl.style.display = 'none';
      try {
        await global.ATS_API.correctStudentStatus({
          teacherId: teacherId,
          studentId: student.id,
          date: todayDate,
          newStatus: document.getElementById('koreksi-status').value,
          reason: document.getElementById('koreksi-reason').value
        });
        closeModal();
        app.showToast('Status siswa berhasil dikoreksi.', 'success');
        await onSaved();
      } catch (err) {
        errEl.textContent = err.message || 'Gagal menyimpan koreksi.';
        errEl.style.display = 'block';
      }
    });
  }

  function renderBeranda(mainEl, app, session, data, refresh) {
    var s = data.todaySession;
    var tr = data.teacherRecord;
    var isOpen = s && s.status === 'open';
    var isClosed = s && s.status === 'closed';

    var sessionBadge = isOpen
      ? '<span class="badge badge-hadir">Sesi Dibuka</span>'
      : isClosed
      ? '<span class="badge badge-alpa">Sesi Ditutup</span>'
      : '<span class="badge badge-menunggu">Belum Dibuka</span>';

    var filterProgram = renderBeranda._programFilter || 'ALL';
    var filterBatch = renderBeranda._batchFilter || 'ALL';
    var pbOpts = collectProgramBatchOptions(data.students);

    var filteredStudents = data.students
      .filter(function (st) {
        return matchesProgramBatch(st.kelas, filterProgram, filterBatch);
      })
      .sort(function (a, b) {
        var ka = String(a.kelas || '').localeCompare(String(b.kelas || ''));
        if (ka !== 0) return ka;
        return String(a.name || '').localeCompare(String(b.name || ''));
      });

    var sudahAbsenCount = filteredStudents.filter(function (st) {
      return st.attendance && st.attendance.status;
    }).length;
    var belumAbsenCount = filteredStudents.length - sudahAbsenCount;

    var programOptionsHtml =
      '<option value="ALL"' + (filterProgram === 'ALL' ? ' selected' : '') + '>Semua Program / Kelas</option>' +
      pbOpts.programs
        .map(function (p) {
          return '<option value="' + app.escapeHtml(p) + '"' + (p === filterProgram ? ' selected' : '') + '>' + app.escapeHtml(p) + '</option>';
        })
        .join('');

    var batchOptionsHtml =
      '<option value="ALL"' + (filterBatch === 'ALL' ? ' selected' : '') + '>Semua Batch</option>' +
      '<option value="NONE"' + (filterBatch === 'NONE' ? ' selected' : '') + '>Tanpa Batch</option>' +
      pbOpts.batches
        .map(function (b) {
          return '<option value="' + app.escapeHtml(b) + '"' + (b === filterBatch ? ' selected' : '') + '>' + app.escapeHtml(b) + '</option>';
        })
        .join('');

    var studentRows = filteredStudents
      .map(function (st) {
        var att = st.attendance;
        var statusText = att ? att.status : 'Belum Absen';
        return (
          '<tr>' +
          '  <td><strong>' + app.escapeHtml(st.name) + '</strong><br /><span class="muted" style="font-size:0.8rem;">' + app.escapeHtml(st.id) + (st.kelas ? ' · ' + app.escapeHtml(st.kelas) : '') + '</span></td>' +
          '  <td><span class="' + statusBadgeClass(statusText) + '">' + app.escapeHtml(statusText) + '</span></td>' +
          '  <td>' + app.escapeHtml(att && att.checkInTime ? att.checkInTime : '-') + '</td>' +
          '  <td><button type="button" class="btn btn-outline btn-sm btn-koreksi" data-sid="' + app.escapeHtml(st.id) + '">Koreksi</button></td>' +
          '</tr>'
        );
      })
      .join('');

    mainEl.innerHTML =
      '<div class="stack-md">' +
      // G1: Absen Guru
      '  <section class="card card-interactive">' +
      '    <h2 class="card-title">Absen Mengajar Guru (' + app.escapeHtml(data.todayDate) + ')</h2>' +
      '    <div class="grid-auto" style="margin-bottom:12px;">' +
      '      <div class="stat-box"><div class="stat-label">Status Guru</div><div style="margin-top:4px;"><span class="' + statusBadgeClass(tr ? tr.status : 'Belum Absen') + '">' + app.escapeHtml(tr ? tr.status : 'Belum Absen') + '</span></div></div>' +
      '      <div class="stat-box"><div class="stat-label">Masuk / Pulang</div><div class="stat-value" style="font-size:1.05rem;">' + app.escapeHtml(tr && tr.checkInTime ? tr.checkInTime : '--:--') + ' / ' + app.escapeHtml(tr && tr.checkOutTime ? tr.checkOutTime : '--:--') + '</div></div>' +
      '    </div>' +
      '    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,170px),1fr));gap:10px;">' +
      '      <button type="button" id="btn-guru-masuk" class="btn btn-primary">Absen Masuk Guru</button>' +
      '      <button type="button" id="btn-guru-pulang" class="btn btn-dark">Absen Pulang Guru</button>' +
      '    </div>' +
      '  </section>' +

      // G2, G3, G6: Kontrol Sesi
      '  <section class="card card-interactive">' +
      '    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px;">' +
      '      <h2 class="card-title" style="margin:0;">Sesi Kelas Hari Ini</h2>' +
      sessionBadge +
      '    </div>' +
      '    <div style="display:flex;gap:10px;flex-wrap:wrap;">' +
      (isOpen
        ? '<button type="button" id="btn-open-qr" class="btn btn-primary" style="flex:1 1 160px;">Tampilkan Layar QR</button>' +
          '<button type="button" id="btn-close-session" class="btn btn-danger" style="flex:1 1 160px;">Tutup Sesi</button>'
        : isClosed
        ? '<p class="muted" style="margin:0;">Sesi hari ini sudah ditutup.</p>'
        : '<button type="button" id="btn-open-session" class="btn btn-primary btn-block">Buka Sesi Hari Ini</button>') +
      '    </div>' +
      '  </section>' +

      // G4 & G5: Daftar Siswa
      '  <section class="card">' +
      '    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">' +
      '      <h2 class="card-title" style="margin:0;">Daftar Siswa</h2>' +
      '      <span class="muted">Sudah: <strong>' + sudahAbsenCount + '</strong> · Belum: <strong>' + belumAbsenCount + '</strong></span>' +
      '    </div>' +
      '    <div class="grid-auto" style="margin-bottom:12px;">' +
      '      <div class="form-group" style="margin:0;">' +
      '        <label class="form-label" for="guru-program-filter">Filter Program / Kelas</label>' +
      '        <select id="guru-program-filter" class="form-control">' + programOptionsHtml + '</select>' +
      '      </div>' +
      '      <div class="form-group" style="margin:0;">' +
      '        <label class="form-label" for="guru-batch-filter">Filter Batch</label>' +
      '        <select id="guru-batch-filter" class="form-control">' + batchOptionsHtml + '</select>' +
      '      </div>' +
      '    </div>' +
      '    <div class="table-wrap">' +
      '      <table class="table">' +
      '        <thead><tr><th>Siswa</th><th>Status</th><th>Masuk</th><th>Aksi</th></tr></thead>' +
      '        <tbody>' + (studentRows || '<tr><td colspan="4" class="muted">Tidak ada siswa pada filter ini.</td></tr>') + '</tbody>' +
      '      </table>' +
      '    </div>' +
      '  </section>' +
      '</div>';

    async function handleGuruCheck(action) {
      var btn = document.getElementById(action === 'masuk' ? 'btn-guru-masuk' : 'btn-guru-pulang');
      btn.disabled = true;
      var orig = btn.textContent;
      btn.textContent = 'Meminta GPS...';
      try {
        var loc = await app.getBrowserLocation();
        var res = await global.ATS_API.teacherCheckInOut({
          teacherId: session.user.id,
          action: action,
          lat: loc.lat,
          lng: loc.lng
        });
        await app.showResultModal({
          type: 'success',
          title: action === 'masuk' ? 'Absen Masuk Guru Berhasil' : 'Absen Pulang Guru Berhasil',
          message: res.message
        });
        await refresh();
      } catch (err) {
        await app.showResultModal({
          type: 'error',
          title: 'Gagal Absen Guru',
          message: err.message || 'Gagal mencatat absen guru.'
        });
      } finally {
        btn.disabled = false;
        btn.textContent = orig;
      }
    }

    document.getElementById('btn-guru-masuk').addEventListener('click', function () {
      handleGuruCheck('masuk');
    });
    document.getElementById('btn-guru-pulang').addEventListener('click', function () {
      handleGuruCheck('pulang');
    });

    var openBtn = document.getElementById('btn-open-session');
    if (openBtn) {
      openBtn.addEventListener('click', async function () {
        var ok = await app.showConfirm({
          title: 'Buka Sesi Absensi Hari Ini?',
          message: 'Setelah sesi dibuka, siswa dapat mulai memindai QR dan mencatat absensi masuk.',
          confirmText: 'Ya, Buka Sesi'
        });
        if (!ok) return;
        try {
          await global.ATS_API.openSession(session.user.id);
          app.showToast('Sesi hari ini dibuka.', 'success');
          await refresh();
        } catch (err) {
          app.showToast(err.message || 'Gagal membuka sesi.', 'error');
        }
      });
    }

    var qrBtn = document.getElementById('btn-open-qr');
    if (qrBtn) {
      qrBtn.addEventListener('click', function () {
        global.location.hash = '#/guru/qr';
      });
    }

    var closeBtn = document.getElementById('btn-close-session');
    if (closeBtn) {
      closeBtn.addEventListener('click', async function () {
        var ok = await app.showConfirm({
          title: 'Tutup Sesi Hari Ini?',
          message: 'Siswa yang belum absen dan tanpa izin disetujui akan otomatis menjadi Alpa.',
          confirmText: 'Ya, Tutup Sesi',
          danger: true
        });
        if (!ok) return;
        try {
          var res = await global.ATS_API.closeSession(session.user.id);
          var totalAlpa = res.totalAlpaCount != null ? res.totalAlpaCount : res.alpaCount;
          var existingAlpa = res.existingAlpaCount || 0;
          await app.showResultModal({
            type: 'success',
            title: 'Sesi Ditutup',
            message:
              'Total Alpa pada sesi ini: ' +
              totalAlpa +
              ' siswa (belum absen: ' +
              res.alpaCount +
              ', di luar jangkauan/lainnya: ' +
              existingAlpa +
              ').'
          });
          await refresh();
        } catch (err) {
          await app.showResultModal({
            type: 'error',
            title: 'Gagal Menutup Sesi',
            message: err.message || 'Gagal menutup sesi.'
          });
        }
      });
    }

    document.getElementById('guru-program-filter').addEventListener('change', function (e) {
      renderBeranda._programFilter = e.target.value;
      renderBeranda(mainEl, app, session, data, refresh);
    });

    document.getElementById('guru-batch-filter').addEventListener('change', function (e) {
      renderBeranda._batchFilter = e.target.value;
      renderBeranda(mainEl, app, session, data, refresh);
    });

    mainEl.querySelectorAll('.btn-koreksi').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var sid = btn.getAttribute('data-sid');
        var stu = data.students.find(function (x) {
          return x.id === sid;
        });
        if (stu) {
          openCorrectionModal(app, session.user.id, stu, data.todayDate, refresh);
        }
      });
    });
  }

  // G3: Layar QR khusus (tanpa data lain), berganti tiap 30 detik dengan hitung mundur
  async function renderQrScreen(mainEl, app, session, data) {
    clearQrTimer();

    if (!data.todaySession || data.todaySession.status !== 'open') {
      mainEl.innerHTML =
        '<div class="card" style="text-align:center;">' +
        '  <h2 class="card-title">Layar QR Khusus</h2>' +
        '  <p class="muted">Sesi hari ini belum dibuka. Buka sesi terlebih dahulu di menu Sesi.</p>' +
        '  <button type="button" id="btn-back-sesi" class="btn btn-primary">Kembali ke Sesi</button>' +
        '</div>';
      document.getElementById('btn-back-sesi').addEventListener('click', function () {
        global.location.hash = '#/guru';
      });
      return;
    }

    mainEl.innerHTML =
      '<div class="card" style="text-align:center;padding:28px 20px;">' +
      '  <h2 class="card-title" style="margin-bottom:4px;">Pindai QR Absensi</h2>' +
      '  <p class="muted" style="margin-top:0;">Akatsuki Tourism School · ' + app.escapeHtml(data.todayDate) + '</p>' +
      '  <div id="guru-qr-box" style="margin:18px auto;padding:14px;background:#fff;border:1px solid var(--color-border);border-radius:14px;display:inline-block;"></div>' +
      '  <div style="margin-top:8px;">' +
      '    <span class="badge badge-izin" id="guru-qr-countdown" style="font-size:0.95rem;padding:6px 14px;">Berganti dalam 30 detik</span>' +
      '  </div>' +
      '  <p class="muted" style="margin:10px 0 18px;font-size:0.84rem;">Kode: <code id="guru-qr-code-text">-</code></p>' +
      '  <button type="button" id="btn-back-from-qr" class="btn btn-outline">Kembali ke Sesi</button>' +
      '</div>';

    document.getElementById('btn-back-from-qr').addEventListener('click', function () {
      clearQrTimer();
      global.location.hash = '#/guru';
    });

    async function refreshQr() {
      var token = await global.ATS_API.rotateQrToken(session.user.id);
      var qrBox = document.getElementById('guru-qr-box');
      var codeText = document.getElementById('guru-qr-code-text');
      if (!qrBox || !codeText) {
        clearQrTimer();
        return;
      }
      renderQrCodeInto(qrBox, token.code);
      codeText.textContent = token.code;
      return token.expiresAt;
    }

    var expiresAt = await refreshQr();
    qrIntervalId = setInterval(async function () {
      var cdEl = document.getElementById('guru-qr-countdown');
      if (!cdEl) {
        clearQrTimer();
        return;
      }
      var remaining = Math.ceil((expiresAt - Date.now()) / 1000);
      if (remaining <= 0) {
        expiresAt = await refreshQr();
        remaining = 30;
      }
      cdEl.textContent = 'Berganti dalam ' + remaining + ' detik';
    }, 1000);
  }

  function renderRiwayat(mainEl, app, data) {
    var rows = data.sessionHistory
      .map(function (ses) {
        var sum = ses.summary;
        var sesBadgeClass = ses.status === 'open' ? 'badge-hadir' : ses.status === 'closed' ? 'badge-alpa' : 'badge-terlambat';
        var sesLabel = ses.status === 'open' ? 'Dibuka' : ses.status === 'closed' ? 'Ditutup' : 'Belum Dibuka';
        return (
          '<tr>' +
          '  <td><strong>' + app.escapeHtml(ses.date) + '</strong></td>' +
          '  <td><span class="badge ' + sesBadgeClass + '">' + app.escapeHtml(sesLabel) + '</span></td>' +
          '  <td>' + sum.Hadir + '</td>' +
          '  <td>' + sum.Terlambat + '</td>' +
          '  <td>' + (sum.Izin + sum.Sakit) + '</td>' +
          '  <td>' + sum.Alpa + '</td>' +
          '</tr>'
        );
      })
      .join('');

    mainEl.innerHTML =
      '<div class="card">' +
      '  <h2 class="card-title">Riwayat Sesi Mengajar</h2>' +
      '  <div class="table-wrap">' +
      '    <table class="table">' +
      '      <thead><tr><th>Tanggal</th><th>Status</th><th>Hadir</th><th>Terlambat</th><th>Izin/Sakit</th><th>Alpa</th></tr></thead>' +
      '      <tbody>' + (rows || '<tr><td colspan="6" class="muted">Belum ada riwayat sesi.</td></tr>') + '</tbody>' +
      '    </table>' +
      '  </div>' +
      '</div>';
  }

  function renderProfil(mainEl, app, session) {
    var user = session.user;
    mainEl.innerHTML =
      '<div class="stack-md">' +
      '  <section class="card">' +
      '    <h2 class="card-title">Profil Guru</h2>' +
      '    <div class="grid-auto">' +
      '      <div class="stat-box"><div class="stat-label">ID Guru</div><div class="stat-value" style="font-size:1.1rem;">' + app.escapeHtml(user.id) + '</div></div>' +
      '      <div class="stat-box"><div class="stat-label">Nama</div><div class="stat-value" style="font-size:1.1rem;">' + app.escapeHtml(user.name) + '</div></div>' +
      '      <div class="stat-box"><div class="stat-label">Program / Bagian</div><div class="stat-value" style="font-size:1.1rem;">' + app.escapeHtml(user.kelas || '-') + '</div></div>' +
      '    </div>' +
      '  </section>' +
      '  <section class="card">' +
      '    <h2 class="card-title">Ganti PIN / Kata Sandi</h2>' +
      '    <div id="guru-pin-msg" style="display:none;"></div>' +
      '    <form id="guru-pin-form">' +
      '      <div class="form-group">' +
      '        <label class="form-label" for="g-old-pin">PIN Lama</label>' +
      app.renderPinInput('g-old-pin', 'Masukkan PIN saat ini') +
      '      </div>' +
      '      <div class="form-group">' +
      '        <label class="form-label" for="g-new-pin">PIN Baru (6 angka)</label>' +
      app.renderPinInput('g-new-pin', 'Minimal 6 angka berbeda') +
      '      </div>' +
      '      <div class="form-group">' +
      '        <label class="form-label" for="g-conf-pin">Ulangi PIN Baru</label>' +
      app.renderPinInput('g-conf-pin', 'Ketik ulang PIN baru') +
      '      </div>' +
      '      <button type="submit" class="btn btn-primary btn-block">Simpan PIN Baru</button>' +
      '    </form>' +
      '  </section>' +
      '  <section class="card">' +
      '    <h2 class="card-title">Akun</h2>' +
      '    <p class="muted" style="margin-top:0;">Keluar dari sesi akun Anda di perangkat ini.</p>' +
      '    <button type="button" id="btn-guru-logout" class="btn btn-danger btn-block">Keluar dari Akun</button>' +
      '  </section>' +
      '</div>';

    app.bindPinToggles(mainEl);

    document.getElementById('btn-guru-logout').addEventListener('click', function () {
      app.handleLogout();
    });

    document.getElementById('guru-pin-form').addEventListener('submit', async function (e) {
      e.preventDefault();
      var msgEl = document.getElementById('guru-pin-msg');
      msgEl.style.display = 'none';
      var oldPin = document.getElementById('g-old-pin').value.trim();
      var newPin = document.getElementById('g-new-pin').value.trim();
      var confPin = document.getElementById('g-conf-pin').value.trim();

      if (newPin !== confPin) {
        await app.showResultModal({
          type: 'error',
          title: 'PIN Tidak Cocok',
          message: 'Konfirmasi PIN baru tidak cocok.'
        });
        return;
      }

      try {
        await global.ATS_API.changePin(user.id, oldPin, newPin);
        e.target.reset();
        await app.showResultModal({
          type: 'success',
          title: 'PIN Diperbarui',
          message: 'PIN / kata sandi Guru berhasil diubah.'
        });
      } catch (err) {
        await app.showResultModal({
          type: 'error',
          title: 'Gagal Mengganti PIN',
          message: err.message || 'Gagal mengganti PIN.'
        });
      }
    });
  }

  async function render(container, app, session, subRoute) {
    clearQrTimer();
    var currentTab = subRoute || 'beranda';
    if (['beranda', 'qr', 'riwayat', 'profil'].indexOf(currentTab) === -1) {
      currentTab = 'beranda';
    }

    var navIcons = {
      beranda:
        '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>',
      qr:
        '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3z"/><path d="M18 18h3v3h-3z"/><path d="M14 20h1"/></svg>',
      riwayat:
        '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
      profil:
        '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>'
    };

    container.innerHTML =
      '<main id="guru-main" class="mobile-main"><div class="card">Memuat data guru...</div></main>' +
      '<nav class="bottom-nav" aria-label="Menu Guru">' +
      '  <button type="button" class="bottom-nav-item ' + (currentTab === 'beranda' ? 'active' : '') + '" data-route="#/guru"><span class="bottom-nav-icon">' + navIcons.beranda + '</span><span>Sesi</span></button>' +
      '  <button type="button" class="bottom-nav-item ' + (currentTab === 'qr' ? 'active' : '') + '" data-route="#/guru/qr"><span class="bottom-nav-icon">' + navIcons.qr + '</span><span>Layar QR</span></button>' +
      '  <button type="button" class="bottom-nav-item ' + (currentTab === 'riwayat' ? 'active' : '') + '" data-route="#/guru/riwayat"><span class="bottom-nav-icon">' + navIcons.riwayat + '</span><span>Riwayat</span></button>' +
      '  <button type="button" class="bottom-nav-item ' + (currentTab === 'profil' ? 'active' : '') + '" data-route="#/guru/profil"><span class="bottom-nav-icon">' + navIcons.profil + '</span><span>Profil</span></button>' +
      '</nav>';

    container.querySelectorAll('.bottom-nav-item').forEach(function (btn) {
      btn.addEventListener('click', function () {
        clearQrTimer();
        global.location.hash = btn.getAttribute('data-route');
      });
    });

    async function loadAndRender() {
      var data = await global.ATS_API.getTeacherDashboardData(session.user.id);
      var mainEl = document.getElementById('guru-main');
      if (!mainEl) return;
      if (currentTab === 'beranda') {
        renderBeranda(mainEl, app, session, data, loadAndRender);
      } else if (currentTab === 'qr') {
        await renderQrScreen(mainEl, app, session, data);
      } else if (currentTab === 'riwayat') {
        renderRiwayat(mainEl, app, data);
      } else if (currentTab === 'profil') {
        renderProfil(mainEl, app, session);
      }
    }

    await loadAndRender();
  }

  global.ATS_PAGES = global.ATS_PAGES || {};
  global.ATS_PAGES.guru = { render: render };
})(window);
