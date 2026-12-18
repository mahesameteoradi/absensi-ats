/**
 * Dashboard Siswa (S1 - S6, GPS, Simulasi & Kamera QR, Mode Demo)
 */
(function (global) {
  'use strict';

  var qrScannerInstance = null;
  var scannedQrPayload = '';
  var lastLocationInfo = null;

  function stopCameraScanner() {
    if (qrScannerInstance) {
      try {
        qrScannerInstance.stop().catch(function () {});
      } catch (e) {}
      qrScannerInstance = null;
    }
  }

  function statusBadgeClass(status) {
    var s = String(status || '').toLowerCase();
    if (s === 'hadir' || s === 'disetujui') return 'badge badge-hadir';
    if (s === 'terlambat' || s === 'menunggu') return 'badge badge-terlambat';
    if (s === 'izin' || s === 'sakit') return 'badge badge-izin';
    return 'badge badge-alpa';
  }

  function requestBrowserLocation() {
    return new Promise(function (resolve, reject) {
      if (!global.navigator || !global.navigator.geolocation) {
        reject(new Error('Browser Anda tidak mendukung GPS / Geolocation.'));
        return;
      }
      global.navigator.geolocation.getCurrentPosition(
        function (pos) {
          resolve({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy: Math.round(pos.coords.accuracy || 0)
          });
        },
        function (err) {
          var msg = 'Gagal mengambil lokasi GPS.';
          if (err && err.code === 1) msg = 'Izin lokasi ditolak. Aktifkan izin lokasi di browser.';
          else if (err && err.code === 2) msg = 'Lokasi tidak tersedia.';
          else if (err && err.code === 3) msg = 'Permintaan lokasi habis waktu (timeout).';
          reject(new Error(msg));
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
      );
    });
  }

  function compressImageFile(file) {
    return new Promise(function (resolve, reject) {
      if (!file) {
        resolve({ name: '', dataUrl: '' });
        return;
      }
      var reader = new FileReader();
      reader.onload = function (ev) {
        var img = new Image();
        img.onload = function () {
          var maxW = 300;
          var scale = img.width > maxW ? maxW / img.width : 1;
          var canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          var ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve({
            name: file.name,
            dataUrl: canvas.toDataURL('image/jpeg', 0.55)
          });
        };
        img.onerror = function () {
          reject(new Error('File gambar tidak valid.'));
        };
        img.src = ev.target.result;
      };
      reader.onerror = function () {
        reject(new Error('Gagal membaca file.'));
      };
      reader.readAsDataURL(file);
    });
  }

  function renderBeranda(mainEl, app, session, data, refresh) {
    var s = data.todaySession;
    var rec = data.todayRecord;
    var settings = data.settings;
    var summary = data.monthSummary;

    var sessionLabel = 'Belum Dibuka';
    var sessionBadge = 'badge badge-menunggu';
    if (s && s.status === 'open') {
      sessionLabel = 'Dibuka';
      sessionBadge = 'badge badge-hadir';
    } else if (s && s.status === 'closed') {
      sessionLabel = 'Sudah Ditutup';
      sessionBadge = 'badge badge-alpa';
    }

    var todayStatusText = 'Belum Absen';
    var todayBadge = 'badge badge-menunggu';
    if (rec) {
      todayStatusText = rec.status;
      todayBadge = statusBadgeClass(rec.status);
    }

    var qrStatusHtml = scannedQrPayload
      ? '<span class="badge badge-hadir">QR Siap (' +
        app.escapeHtml(scannedQrPayload === 'SIMULASI_QR_VALID' ? 'Simulasi' : scannedQrPayload) +
        ')</span>'
      : '<span class="badge badge-menunggu">Belum Pindai QR</span>';

    var locationText = lastLocationInfo
      ? 'Jarak ke sekolah: <strong>' +
        lastLocationInfo.distance +
        ' m</strong> (batas ' +
        settings.radiusMeter +
        ' m)'
      : 'Lokasi diminta saat Anda menekan tombol Absen Masuk / Pulang.';

    mainEl.innerHTML =
      '<div class="stack-md">' +
      // S1: Status Hari Ini
      '  <section class="card card-interactive">' +
      '    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">' +
      '      <div>' +
      '        <h2 class="card-title" style="margin:0;">Status Hari Ini (' + app.escapeHtml(data.todayDate) + ')</h2>' +
      '        <span class="muted">Jam masuk ' + app.escapeHtml(settings.jamMasuk) + ' · Batas terlambat ' + app.escapeHtml(settings.batasTerlambat) + '</span>' +
      '      </div>' +
      '      <span class="' + sessionBadge + '">Sesi: ' + sessionLabel + '</span>' +
      '    </div>' +
      '    <div class="grid-auto">' +
      '      <div class="stat-box">' +
      '        <div class="stat-label">Status Absen</div>' +
      '        <div style="margin-top:6px;"><span class="' + todayBadge + '">' + app.escapeHtml(todayStatusText) + '</span></div>' +
      '      </div>' +
      '      <div class="stat-box">' +
      '        <div class="stat-label">Masuk / Pulang</div>' +
      '        <div class="stat-value" style="font-size:1.05rem;">' +
      app.escapeHtml(rec && rec.checkInTime ? rec.checkInTime : '--:--') +
      ' / ' +
      app.escapeHtml(rec && rec.checkOutTime ? rec.checkOutTime : '--:--') +
      '        </div>' +
      '      </div>' +
      '    </div>' +
      '    <p id="siswa-loc-info" class="muted" style="margin:12px 0 0;font-size:0.86rem;">' + locationText + '</p>' +
      '  </section>' +

      // S2: QR & Tombol Absen Besar
      '  <section class="card card-interactive">' +
      '    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px;">' +
      '      <h2 class="card-title" style="margin:0;">Absen QR + GPS</h2>' +
      qrStatusHtml +
      '    </div>' +
      '    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">' +
      '      <button type="button" id="btn-sim-qr" class="btn btn-outline" style="flex:1 1 160px;">Simulasi pindai QR</button>' +
      '      <button type="button" id="btn-cam-qr" class="btn btn-outline" style="flex:1 1 160px;">Buka Kamera (Pindai QR)</button>' +
      '    </div>' +
      '    <div id="qr-camera-box" style="display:none;margin-bottom:14px;">' +
      '      <div id="qr-reader" style="width:100%;max-width:340px;margin:0 auto;border-radius:10px;overflow:hidden;"></div>' +
      '      <div style="text-align:center;margin-top:8px;">' +
      '        <button type="button" id="btn-stop-cam" class="btn btn-sm btn-outline">Tutup Kamera</button>' +
      '      </div>' +
      '    </div>' +
      '    <div id="absen-feedback" style="display:none;"></div>' +
      '    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr));gap:10px;">' +
      '      <button type="button" id="btn-absen-masuk" class="btn btn-primary btn-lg">Absen Masuk</button>' +
      '      <button type="button" id="btn-absen-pulang" class="btn btn-dark btn-lg">Absen Pulang</button>' +
      '    </div>' +
      '  </section>' +

      // Mode Demo
      '  <section class="card" style="border-style:dashed;">' +
      '    <h2 class="card-title">Mode Demo (Paksa Hasil Absensi)</h2>' +
      '    <p class="muted" style="margin-top:0;">Gunakan untuk memperagakan skenario tanpa harus berada di lokasi sekolah atau memindai QR.</p>' +
      '    <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">' +
      '      <select id="demo-outcome-select" class="form-control" style="flex:1 1 200px;">' +
      '        <option value="berhasil">Berhasil (Hadir)</option>' +
      '        <option value="terlambat">Terlambat</option>' +
      '        <option value="di_luar_lokasi">Di luar lokasi sekolah</option>' +
      '        <option value="qr_kedaluwarsa">QR kedaluwarsa</option>' +
      '        <option value="sudah_absen">Sudah absen sebelumnya</option>' +
      '      </select>' +
      '      <button type="button" id="btn-run-demo-absen" class="btn btn-primary" style="flex:0 0 auto;">Mode Demo</button>' +
      '    </div>' +
      '  </section>' +

      // S3: Ringkasan Bulan Ini (tanpa persentase, dengan sisa kuota Alpa & Izin)
      '  <section class="card">' +
      '    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">' +
      '      <h2 class="card-title" style="margin:0;">Ringkasan Bulan Ini (' + app.escapeHtml(summary.month) + ')</h2>' +
      '    </div>' +
      '    <div class="grid-auto" style="margin-bottom:12px;">' +
      '      <div class="stat-box"><div class="stat-label">Hadir</div><div class="stat-value">' + summary.counts.Hadir + '</div></div>' +
      '      <div class="stat-box"><div class="stat-label">Terlambat</div><div class="stat-value">' + summary.counts.Terlambat + '</div></div>' +
      '      <div class="stat-box"><div class="stat-label">Izin</div><div class="stat-value">' + summary.counts.Izin + '</div></div>' +
      '      <div class="stat-box"><div class="stat-label">Sakit</div><div class="stat-value">' + summary.counts.Sakit + '</div></div>' +
      '      <div class="stat-box"><div class="stat-label">Alpa</div><div class="stat-value">' + summary.counts.Alpa + '</div></div>' +
      '    </div>' +
      '    <div class="grid-auto">' +
      '      <div class="stat-box" style="' +
      (summary.alpaState === 'exceeded'
        ? 'background:var(--color-danger-bg);border-color:#F5C2C0;'
        : summary.alpaState === 'warning'
        ? 'background:var(--color-warning-bg);border-color:#F3D999;'
        : '') +
      '">' +
      '        <div class="stat-label">Kuota Alpa</div>' +
      '        <div class="stat-value" style="font-size:1.05rem;">Alpa ' + summary.counts.Alpa + ' dari ' + summary.batasAlpa + '</div>' +
      (summary.alpaState === 'exceeded'
        ? '<span class="badge badge-alpa" style="margin-top:4px;">Melebihi batas</span>'
        : summary.alpaState === 'warning'
        ? '<span class="badge badge-terlambat" style="margin-top:4px;">Mencapai batas</span>'
        : '<span class="muted" style="font-size:0.78rem;">Sisa kuota: ' + Math.max(0, summary.batasAlpa - summary.counts.Alpa) + '</span>') +
      '      </div>' +
      '      <div class="stat-box" style="' +
      (summary.izinState === 'exceeded'
        ? 'background:var(--color-danger-bg);border-color:#F5C2C0;'
        : summary.izinState === 'warning'
        ? 'background:var(--color-warning-bg);border-color:#F3D999;'
        : '') +
      '">' +
      '        <div class="stat-label">Kuota Izin</div>' +
      '        <div class="stat-value" style="font-size:1.05rem;">Izin ' + summary.counts.Izin + ' dari ' + summary.batasIzin + '</div>' +
      (summary.izinState === 'exceeded'
        ? '<span class="badge badge-alpa" style="margin-top:4px;">Melebihi batas</span>'
        : summary.izinState === 'warning'
        ? '<span class="badge badge-terlambat" style="margin-top:4px;">Mencapai batas</span>'
        : '<span class="muted" style="font-size:0.78rem;">Sisa kuota: ' + Math.max(0, summary.batasIzin - summary.counts.Izin) + '</span>') +
      '      </div>' +
      '    </div>' +
      (data.spList && data.spList.length
        ? '<div class="alert alert-error" style="margin:12px 0 0;">Anda memiliki <strong>' +
          data.spList.length +
          ' Surat Peringatan (SP)</strong>. Buka tab <strong>Profil</strong> untuk melihat detail alasan SP.</div>'
        : '') +
      '  </section>' +
      '</div>';

    var feedbackEl = document.getElementById('absen-feedback');
    function showFeedback(msg, isError) {
      feedbackEl.className = 'alert ' + (isError ? 'alert-error' : 'alert-success');
      feedbackEl.textContent = msg;
      feedbackEl.style.display = 'block';
    }

    document.getElementById('btn-sim-qr').addEventListener('click', function () {
      scannedQrPayload = 'SIMULASI_QR_VALID';
      app.showToast('QR simulasi siap digunakan.', 'success');
      refresh();
    });

    var camBox = document.getElementById('qr-camera-box');
    document.getElementById('btn-cam-qr').addEventListener('click', function () {
      if (typeof global.Html5Qrcode === 'undefined') {
        app.showToast('Library kamera QR belum termuat. Gunakan Simulasi pindai QR.', 'error');
        return;
      }
      camBox.style.display = 'block';
      stopCameraScanner();
      qrScannerInstance = new global.Html5Qrcode('qr-reader');
      qrScannerInstance
        .start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 220, height: 220 } },
          function (decodedText) {
            scannedQrPayload = decodedText;
            stopCameraScanner();
            camBox.style.display = 'none';
            app.showToast('QR berhasil dipindai!', 'success');
            refresh();
          },
          function () {}
        )
        .catch(function (err) {
          camBox.style.display = 'none';
          app.showToast('Kamera tidak tersedia/ditolak: ' + (err && err.message ? err.message : err), 'error');
        });
    });

    document.getElementById('btn-stop-cam').addEventListener('click', function () {
      stopCameraScanner();
      camBox.style.display = 'none';
    });

    async function handleAttendance(action) {
      var btn = document.getElementById(action === 'masuk' ? 'btn-absen-masuk' : 'btn-absen-pulang');
      btn.disabled = true;
      var origText = btn.textContent;
      btn.textContent = 'Meminta GPS...';
      try {
        var loc = await app.getBrowserLocation();
        var dist = global.ATS_API.calculateDistanceMeter(
          loc.lat,
          loc.lng,
          settings.schoolLat,
          settings.schoolLng
        );
        lastLocationInfo = { lat: loc.lat, lng: loc.lng, distance: dist };
        var res = await global.ATS_API.submitStudentAttendance({
          userId: session.user.id,
          action: action,
          qrPayload: scannedQrPayload,
          lat: loc.lat,
          lng: loc.lng
        });
        scannedQrPayload = '';
        await app.showResultModal({
          type: res.outOfRange ? 'error' : 'success',
          title: res.outOfRange ? 'Tercatat Alpa (Di Luar Jangkauan)' : 'Absensi Berhasil',
          message: res.message
        });
        await refresh();
      } catch (err) {
        showFeedback(err.message || 'Gagal mencatat absensi.', true);
      } finally {
        btn.disabled = false;
        btn.textContent = origText;
      }
    }

    document.getElementById('btn-absen-masuk').addEventListener('click', function () {
      handleAttendance('masuk');
    });
    document.getElementById('btn-absen-pulang').addEventListener('click', function () {
      handleAttendance('pulang');
    });

    document.getElementById('btn-run-demo-absen').addEventListener('click', async function () {
      var outcome = document.getElementById('demo-outcome-select').value;
      try {
        var res = await global.ATS_API.submitStudentAttendance({
          userId: session.user.id,
          action: 'masuk',
          demoOutcome: outcome
        });
        lastLocationInfo = { distance: res.distanceMeter };
        app.showToast(res.message, 'success');
        await refresh();
      } catch (err) {
        showFeedback(err.message || 'Simulasi gagal.', true);
      }
    });
  }

  function renderRiwayat(mainEl, app, data) {
    var rows = data.history
      .map(function (r) {
        return (
          '<tr>' +
          '  <td>' + app.escapeHtml(r.date) + '</td>' +
          '  <td><span class="' + statusBadgeClass(r.status) + '">' + app.escapeHtml(r.status) + '</span></td>' +
          '  <td>' + app.escapeHtml(r.checkInTime || '-') + '</td>' +
          '  <td>' + app.escapeHtml(r.checkOutTime || '-') + '</td>' +
          '  <td>' + (r.distanceMeter != null ? r.distanceMeter + ' m' : '-') + '</td>' +
          '  <td>' + app.escapeHtml(r.note || '-') + '</td>' +
          '</tr>'
        );
      })
      .join('');

    mainEl.innerHTML =
      '<div class="card">' +
      '  <h2 class="card-title">Riwayat Kehadiran</h2>' +
      '  <div class="table-wrap">' +
      '    <table class="table">' +
      '      <thead><tr><th>Tanggal</th><th>Status</th><th>Masuk</th><th>Pulang</th><th>Jarak</th><th>Catatan</th></tr></thead>' +
      '      <tbody>' + (rows || '<tr><td colspan="6" class="muted">Belum ada data kehadiran.</td></tr>') + '</tbody>' +
      '    </table>' +
      '  </div>' +
      '</div>';
  }

  function renderIzin(mainEl, app, session, data, refresh) {
    var listHtml = data.leaveRequests
      .map(function (lr) {
        var imgHtml = lr.proofDataUrl
          ? '<div style="margin-top:8px;"><img src="' + lr.proofDataUrl + '" alt="Bukti" style="max-width:140px;border-radius:8px;border:1px solid var(--color-border);" /></div>'
          : lr.proofName
          ? '<div class="muted" style="font-size:0.8rem;margin-top:4px;">Lampiran: ' + app.escapeHtml(lr.proofName) + '</div>'
          : '';
        return (
          '<div class="stat-box" style="background:var(--color-white);">' +
          '  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">' +
          '    <strong>' + app.escapeHtml(lr.type) + ' · ' + app.escapeHtml(lr.date) + '</strong>' +
          '    <span class="' + statusBadgeClass(lr.status) + '">' + app.escapeHtml(lr.status) + '</span>' +
          '  </div>' +
          '  <p style="margin:6px 0 0;font-size:0.9rem;">' + app.escapeHtml(lr.reason) + '</p>' +
          imgHtml +
          '</div>'
        );
      })
      .join('');

    mainEl.innerHTML =
      '<div class="stack-md">' +
      '  <section class="card">' +
      '    <h2 class="card-title">Ajukan Izin / Sakit</h2>' +
      '    <div id="izin-error" class="alert alert-error" style="display:none;"></div>' +
      '    <form id="izin-form">' +
      '      <div class="grid-auto">' +
      '        <div class="form-group">' +
      '          <label class="form-label" for="izin-date">Tanggal</label>' +
      '          <input id="izin-date" class="form-control" type="date" value="' + app.escapeHtml(data.todayDate) + '" required />' +
      '        </div>' +
      '        <div class="form-group">' +
      '          <label class="form-label" for="izin-type">Jenis</label>' +
      '          <select id="izin-type" class="form-control">' +
      '            <option value="Izin">Izin</option>' +
      '            <option value="Sakit">Sakit</option>' +
      '          </select>' +
      '        </div>' +
      '      </div>' +
      '      <div class="form-group">' +
      '        <label class="form-label" for="izin-reason">Alasan</label>' +
      '        <textarea id="izin-reason" class="form-control" rows="3" placeholder="Tuliskan alasan izin atau sakit..." required></textarea>' +
      '      </div>' +
      '      <div class="form-group">' +
      '        <label class="form-label" for="izin-proof">Foto Bukti (Wajib)</label>' +
      '        <input id="izin-proof" class="form-control" type="file" accept="image/*" required />' +
      '        <span class="form-hint">Upload foto surat/bukti izin atau sakit (otomatis diperkecil).</span>' +
      '      </div>' +
      '      <button type="submit" id="btn-submit-izin" class="btn btn-primary btn-block">Kirim Pengajuan</button>' +
      '    </form>' +
      '  </section>' +
      '  <section class="card">' +
      '    <h2 class="card-title">Status Pengajuan Saya</h2>' +
      '    <div class="stack-md">' + (listHtml || '<p class="muted">Belum ada pengajuan izin/sakit.</p>') + '</div>' +
      '  </section>' +
      '</div>';

    document.getElementById('izin-form').addEventListener('submit', async function (e) {
      e.preventDefault();
      var errEl = document.getElementById('izin-error');
      errEl.style.display = 'none';
      var fileInput = document.getElementById('izin-proof');
      var file = fileInput.files && fileInput.files[0] ? fileInput.files[0] : null;
      if (!file) {
        errEl.textContent = 'Foto bukti izin/sakit wajib diupload.';
        errEl.style.display = 'block';
        return;
      }
      var ok = await app.showConfirm({
        title: 'Kirim Pengajuan Izin?',
        message: 'Pastikan tanggal, alasan, dan foto bukti sudah sesuai.',
        confirmText: 'Ya, Kirim'
      });
      if (!ok) return;

      var btn = document.getElementById('btn-submit-izin');
      btn.disabled = true;
      btn.textContent = 'Mengirim...';
      try {
        var compressed = await compressImageFile(file);
        await global.ATS_API.submitLeaveRequest({
          userId: session.user.id,
          date: document.getElementById('izin-date').value,
          type: document.getElementById('izin-type').value,
          reason: document.getElementById('izin-reason').value,
          proofName: compressed.name,
          proofDataUrl: compressed.dataUrl
        });
        await app.showResultModal({
          type: 'success',
          title: 'Pengajuan Izin Terkirim',
          message: 'Pengajuan izin beserta foto bukti berhasil dikirim dan menunggu persetujuan Admin.'
        });
        await refresh();
      } catch (err) {
        var msg = err.message || 'Gagal mengirim pengajuan.';
        errEl.textContent = msg;
        errEl.style.display = 'block';
        await app.showResultModal({
          type: 'error',
          title: 'Gagal Mengirim Izin',
          message: msg
        });
      } finally {
        btn.disabled = false;
        btn.textContent = 'Kirim Pengajuan';
      }
    });
  }

  function getIndonesianDateParts(dateStr) {
    var days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
    var months = [
      'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
      'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
    ];
    var parts = String(dateStr || '').split('-');
    if (parts.length !== 3) return { hari: '-', bulan: '-', tahun: '-' };
    var d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    if (isNaN(d.getTime())) return { hari: '-', bulan: '-', tahun: '-' };
    return {
      hari: days[d.getDay()],
      bulan: months[d.getMonth()],
      tahun: String(d.getFullYear())
    };
  }

  function renderSpp(mainEl, app, session, data, refresh) {
    var now = new Date();
    var defaultTime = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
    var initParts = getIndonesianDateParts(data.todayDate);

    var sppListHtml = (data.sppPayments || [])
      .map(function (spp) {
        var imgHtml = spp.proofDataUrl
          ? '<div style="margin-top:8px;"><img src="' + spp.proofDataUrl + '" alt="Bukti SPP" style="max-width:160px;border-radius:8px;border:1px solid var(--color-border);" /></div>'
          : '';
        return (
          '<div class="stat-box" style="background:var(--color-white);">' +
          '  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">' +
          '    <strong>' + app.escapeHtml(spp.hari) + ', ' + app.escapeHtml(spp.tanggal) + ' · ' + app.escapeHtml(spp.jamBayar) + '</strong>' +
          '    <span class="' + statusBadgeClass(spp.status) + '">' + app.escapeHtml(spp.status) + '</span>' +
          '  </div>' +
          '  <p class="muted" style="margin:4px 0 0;font-size:0.86rem;">Bulan: <strong>' + app.escapeHtml(spp.bulan) + '</strong> · Tahun: <strong>' + app.escapeHtml(spp.tahun) + '</strong></p>' +
          imgHtml +
          '</div>'
        );
      })
      .join('');

    mainEl.innerHTML =
      '<div class="stack-md">' +
      '  <section class="card">' +
      '    <h2 class="card-title">Upload Bukti Pembayaran SPP</h2>' +
      '    <div id="spp-error" class="alert alert-error" style="display:none;"></div>' +
      '    <form id="spp-form">' +
      '      <div class="grid-auto">' +
      '        <div class="form-group">' +
      '          <label class="form-label" for="spp-date">Tanggal Bayar</label>' +
      '          <input id="spp-date" class="form-control" type="date" value="' + app.escapeHtml(data.todayDate) + '" required />' +
      '        </div>' +
      '        <div class="form-group">' +
      '          <label class="form-label" for="spp-time">Jam Bayar</label>' +
      '          <input id="spp-time" class="form-control" type="time" value="' + app.escapeHtml(defaultTime) + '" required />' +
      '        </div>' +
      '      </div>' +
      '      <div class="grid-auto" style="margin-bottom:14px;">' +
      '        <div class="stat-box"><div class="stat-label">Hari</div><div id="spp-hari-val" class="stat-value" style="font-size:1rem;">' + app.escapeHtml(initParts.hari) + '</div></div>' +
      '        <div class="stat-box"><div class="stat-label">Bulan</div><div id="spp-bulan-val" class="stat-value" style="font-size:1rem;">' + app.escapeHtml(initParts.bulan) + '</div></div>' +
      '        <div class="stat-box"><div class="stat-label">Tahun</div><div id="spp-tahun-val" class="stat-value" style="font-size:1rem;">' + app.escapeHtml(initParts.tahun) + '</div></div>' +
      '      </div>' +
      '      <div class="form-group">' +
      '        <label class="form-label" for="spp-proof">Foto Bukti Pembayaran SPP (Wajib)</label>' +
      '        <input id="spp-proof" class="form-control" type="file" accept="image/*" required />' +
      '        <span class="form-hint">Upload foto struk/transfer pembayaran SPP (otomatis diperkecil) untuk di-ACC Admin.</span>' +
      '      </div>' +
      '      <button type="submit" id="btn-submit-spp" class="btn btn-primary btn-block">Kirim Bukti SPP</button>' +
      '    </form>' +
      '  </section>' +
      '  <section class="card">' +
      '    <h2 class="card-title">Riwayat Pembayaran SPP</h2>' +
      '    <div class="stack-md">' + (sppListHtml || '<p class="muted">Belum ada bukti pembayaran SPP.</p>') + '</div>' +
      '  </section>' +
      '</div>';

    var dateInput = document.getElementById('spp-date');
    dateInput.addEventListener('change', function () {
      var p = getIndonesianDateParts(dateInput.value);
      document.getElementById('spp-hari-val').textContent = p.hari;
      document.getElementById('spp-bulan-val').textContent = p.bulan;
      document.getElementById('spp-tahun-val').textContent = p.tahun;
    });

    document.getElementById('spp-form').addEventListener('submit', async function (e) {
      e.preventDefault();
      var errEl = document.getElementById('spp-error');
      errEl.style.display = 'none';
      var fileInput = document.getElementById('spp-proof');
      var file = fileInput.files && fileInput.files[0] ? fileInput.files[0] : null;
      if (!file) {
        errEl.textContent = 'Foto bukti pembayaran SPP wajib diupload.';
        errEl.style.display = 'block';
        return;
      }
      var ok = await app.showConfirm({
        title: 'Kirim Bukti Pembayaran SPP?',
        message: 'Bukti pembayaran akan dikirim untuk diperiksa dan di-ACC oleh Admin.',
        confirmText: 'Ya, Kirim'
      });
      if (!ok) return;

      var btn = document.getElementById('btn-submit-spp');
      btn.disabled = true;
      btn.textContent = 'Mengirim...';
      try {
        var compressed = await compressImageFile(file);
        var p = getIndonesianDateParts(dateInput.value);
        await global.ATS_API.submitSppPayment({
          userId: session.user.id,
          tanggal: dateInput.value,
          hari: p.hari,
          bulan: p.bulan,
          tahun: p.tahun,
          jamBayar: document.getElementById('spp-time').value,
          proofName: compressed.name,
          proofDataUrl: compressed.dataUrl
        });
        await app.showResultModal({
          type: 'success',
          title: 'Bukti SPP Terkirim',
          message: 'Bukti pembayaran SPP berhasil dikirim dan menunggu ACC Admin.'
        });
        await refresh();
      } catch (err) {
        var sppErrMsg = err.message || 'Gagal mengirim bukti SPP.';
        errEl.textContent = sppErrMsg;
        errEl.style.display = 'block';
        await app.showResultModal({
          type: 'error',
          title: 'Gagal Mengirim Bukti SPP',
          message: sppErrMsg
        });
      } finally {
        btn.disabled = false;
        btn.textContent = 'Kirim Bukti SPP';
      }
    });
  }

  function renderProfil(mainEl, app, session, data) {
    var user = session.user;
    mainEl.innerHTML =
      '<div class="stack-md">' +
      '  <section class="card">' +
      '    <h2 class="card-title">Profil Siswa</h2>' +
      '    <div class="grid-auto">' +
      '      <div class="stat-box"><div class="stat-label">ID Siswa</div><div class="stat-value" style="font-size:1.1rem;">' + app.escapeHtml(user.id) + '</div></div>' +
      '      <div class="stat-box"><div class="stat-label">Nama</div><div class="stat-value" style="font-size:1.1rem;">' + app.escapeHtml(user.name) + '</div></div>' +
      '      <div class="stat-box"><div class="stat-label">Program / Kelas</div><div class="stat-value" style="font-size:1.1rem;">' + app.escapeHtml(user.kelas || '-') + '</div></div>' +
      '      <div class="stat-box"><div class="stat-label">HP Terikat (Simulasi)</div><div class="stat-value" style="font-size:1.1rem;"><code>' + app.escapeHtml(user.boundDeviceId || data.deviceId) + '</code></div></div>' +
      '    </div>' +
      '  </section>' +
      // S7: Surat Peringatan (SP) yang pernah diterima
      '  <section class="card">' +
      '    <h2 class="card-title">Surat Peringatan (SP)</h2>' +
      (data.spList && data.spList.length
        ? '<div class="stack-md">' +
          data.spList
            .map(function (sp) {
              return (
                '<div class="stat-box" style="background:var(--color-danger-bg);border-color:#F5C2C0;">' +
                '  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">' +
                '    <strong>' + app.escapeHtml(sp.nomor) + '</strong>' +
                '    <span class="badge ' + (sp.statusPenyerahan === 'Sudah Diserahkan' ? 'badge-hadir' : 'badge-terlambat') + '">' + app.escapeHtml(sp.statusPenyerahan) + '</span>' +
                '  </div>' +
                '  <p style="margin:6px 0 4px;font-size:0.9rem;"><strong>Alasan:</strong> ' + app.escapeHtml(sp.alasan) + '</p>' +
                (sp.catatanAdmin ? '<p style="margin:0 0 4px;font-size:0.88rem;"><strong>Catatan Admin:</strong> ' + app.escapeHtml(sp.catatanAdmin) + '</p>' : '') +
                '  <span class="muted" style="font-size:0.8rem;">Tanggal terbit: ' + app.escapeHtml(sp.tanggal) + ' · Bulan terkait: ' + app.escapeHtml(sp.bulan) + '</span>' +
                '</div>'
              );
            })
            .join('') +
          '</div>'
        : '<p class="muted" style="margin:0;">Tidak ada Surat Peringatan (SP).</p>') +
      '  </section>' +
      '  <section class="card">' +
      '    <h2 class="card-title">Ganti PIN</h2>' +
      '    <div id="profil-pin-msg" style="display:none;"></div>' +
      '    <form id="profil-pin-form">' +
      '      <div class="form-group">' +
      '        <label class="form-label" for="p-old-pin">PIN Lama</label>' +
      app.renderPinInput('p-old-pin', 'Masukkan PIN saat ini') +
      '      </div>' +
      '      <div class="form-group">' +
      '        <label class="form-label" for="p-new-pin">PIN Baru (6 angka)</label>' +
      app.renderPinInput('p-new-pin', 'Minimal 6 angka berbeda') +
      '      </div>' +
      '      <div class="form-group">' +
      '        <label class="form-label" for="p-conf-pin">Ulangi PIN Baru</label>' +
      app.renderPinInput('p-conf-pin', 'Ketik ulang PIN baru') +
      '      </div>' +
      '      <button type="submit" class="btn btn-primary btn-block">Simpan PIN Baru</button>' +
      '    </form>' +
      '  </section>' +
      '</div>';

    app.bindPinToggles(mainEl);

    document.getElementById('profil-pin-form').addEventListener('submit', async function (e) {
      e.preventDefault();
      var msgEl = document.getElementById('profil-pin-msg');
      msgEl.style.display = 'none';
      var oldPin = document.getElementById('p-old-pin').value.trim();
      var newPin = document.getElementById('p-new-pin').value.trim();
      var confPin = document.getElementById('p-conf-pin').value.trim();

      if (newPin !== confPin) {
        msgEl.className = 'alert alert-error';
        msgEl.textContent = 'Konfirmasi PIN baru tidak cocok.';
        msgEl.style.display = 'block';
        return;
      }

      try {
        await global.ATS_API.changePin(user.id, oldPin, newPin);
        msgEl.className = 'alert alert-success';
        msgEl.textContent = 'PIN berhasil diubah.';
        msgEl.style.display = 'block';
        e.target.reset();
        app.showToast('PIN berhasil diperbarui.', 'success');
      } catch (err) {
        msgEl.className = 'alert alert-error';
        msgEl.textContent = err.message || 'Gagal mengganti PIN.';
        msgEl.style.display = 'block';
      }
    });
  }

  async function render(container, app, session, subRoute) {
    stopCameraScanner();
    var currentTab = subRoute || 'beranda';
    if (['beranda', 'riwayat', 'izin', 'spp', 'profil'].indexOf(currentTab) === -1) {
      currentTab = 'beranda';
    }

    var navIcons = {
      beranda:
        '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>',
      riwayat:
        '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
      izin:
        '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>',
      spp:
        '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></svg>',
      profil:
        '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>'
    };

    container.innerHTML =
      '<main id="siswa-main" class="mobile-main"><div class="card">Memuat data siswa...</div></main>' +
      '<nav class="bottom-nav" aria-label="Menu Siswa">' +
      '  <button type="button" class="bottom-nav-item ' + (currentTab === 'beranda' ? 'active' : '') + '" data-route="#/siswa"><span class="bottom-nav-icon">' + navIcons.beranda + '</span><span>Beranda</span></button>' +
      '  <button type="button" class="bottom-nav-item ' + (currentTab === 'riwayat' ? 'active' : '') + '" data-route="#/siswa/riwayat"><span class="bottom-nav-icon">' + navIcons.riwayat + '</span><span>Riwayat</span></button>' +
      '  <button type="button" class="bottom-nav-item ' + (currentTab === 'izin' ? 'active' : '') + '" data-route="#/siswa/izin"><span class="bottom-nav-icon">' + navIcons.izin + '</span><span>Izin</span></button>' +
      '  <button type="button" class="bottom-nav-item ' + (currentTab === 'spp' ? 'active' : '') + '" data-route="#/siswa/spp"><span class="bottom-nav-icon">' + navIcons.spp + '</span><span>SPP</span></button>' +
      '  <button type="button" class="bottom-nav-item ' + (currentTab === 'profil' ? 'active' : '') + '" data-route="#/siswa/profil"><span class="bottom-nav-icon">' + navIcons.profil + '</span><span>Profil</span></button>' +
      '</nav>';

    container.querySelectorAll('.bottom-nav-item').forEach(function (btn) {
      btn.addEventListener('click', function () {
        stopCameraScanner();
        global.location.hash = btn.getAttribute('data-route');
      });
    });

    async function loadAndRender() {
      var data = await global.ATS_API.getStudentDashboardData(session.user.id);
      var mainEl = document.getElementById('siswa-main');
      if (!mainEl) return;
      if (currentTab === 'beranda') {
        renderBeranda(mainEl, app, session, data, loadAndRender);
      } else if (currentTab === 'riwayat') {
        renderRiwayat(mainEl, app, data);
      } else if (currentTab === 'izin') {
        renderIzin(mainEl, app, session, data, loadAndRender);
      } else if (currentTab === 'spp') {
        renderSpp(mainEl, app, session, data, loadAndRender);
      } else if (currentTab === 'profil') {
        renderProfil(mainEl, app, session, data);
      }
    }

    await loadAndRender();
  }

  global.ATS_PAGES = global.ATS_PAGES || {};
  global.ATS_PAGES.siswa = { render: render };
})(window);
