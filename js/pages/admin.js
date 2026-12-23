/**
 * Dashboard Admin (A1 - A8)
 */
(function (global) {
  'use strict';

  function statusBadgeClass(status) {
    var s = String(status || '').toLowerCase();
    if (s === 'hadir' || s === 'disetujui' || s === 'aktif') return 'badge badge-hadir';
    if (s === 'terlambat' || s.indexOf('menunggu') !== -1) return 'badge badge-terlambat';
    if (s === 'izin' || s === 'sakit') return 'badge badge-izin';
    return 'badge badge-alpa';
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

  function collectProgramBatchOptions(users, programsList) {
    var programs = Array.isArray(programsList) ? programsList.slice() : ['Tokyo Class'];
    var batches = ['Batch 1', 'Batch 2', 'Batch 3', 'Batch 4', 'Batch 5'];
    (users || []).forEach(function (u) {
      var parsed = parseProgramBatch(u.kelas);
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

  function buildProgramOptionsHtml(app, programs, selectedProgram) {
    return (
      '<option value="ALL"' + (!selectedProgram || selectedProgram === 'ALL' ? ' selected' : '') + '>Semua Program / Kelas</option>' +
      programs
        .map(function (p) {
          return '<option value="' + app.escapeHtml(p) + '"' + (p === selectedProgram ? ' selected' : '') + '>' + app.escapeHtml(p) + '</option>';
        })
        .join('')
    );
  }

  function buildBatchOptionsHtml(app, batches, selectedBatch) {
    return (
      '<option value="ALL"' + (!selectedBatch || selectedBatch === 'ALL' ? ' selected' : '') + '>Semua Batch</option>' +
      '<option value="NONE"' + (selectedBatch === 'NONE' ? ' selected' : '') + '>Tanpa Batch</option>' +
      batches
        .map(function (b) {
          return '<option value="' + app.escapeHtml(b) + '"' + (b === selectedBatch ? ' selected' : '') + '>' + app.escapeHtml(b) + '</option>';
        })
        .join('')
    );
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

  // A1: Ringkasan Hari Ini
  function renderRingkasan(contentEl, app, data) {
    var sesLabel = 'Belum Dibuka';
    var sesClass = 'badge badge-menunggu';
    if (data.todaySession && data.todaySession.status === 'open') {
      sesLabel = 'Dibuka';
      sesClass = 'badge badge-hadir';
    } else if (data.todaySession && data.todaySession.status === 'closed') {
      sesLabel = 'Ditutup';
      sesClass = 'badge badge-izin';
    }

    contentEl.innerHTML =
      '<div class="stack-md">' +
      '  <section class="card">' +
      '    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:14px;">' +
      '      <div>' +
      '        <h2 class="card-title" style="margin:0;">Ringkasan Hari Ini (' + app.escapeHtml(data.todayDate) + ')</h2>' +
      '        <span class="muted">Total Siswa Aktif: <strong>' + data.totalActiveStudents + '</strong></span>' +
      '      </div>' +
      '      <span class="' + sesClass + '">Sesi: ' + sesLabel + '</span>' +
      '    </div>' +
      '    <div class="grid-auto">' +
      '      <div class="stat-box"><div class="stat-label">Hadir</div><div class="stat-value">' + data.todayCounts.Hadir + '</div></div>' +
      '      <div class="stat-box"><div class="stat-label">Terlambat</div><div class="stat-value">' + data.todayCounts.Terlambat + '</div></div>' +
      '      <div class="stat-box"><div class="stat-label">Izin</div><div class="stat-value">' + data.todayCounts.Izin + '</div></div>' +
      '      <div class="stat-box"><div class="stat-label">Sakit</div><div class="stat-value">' + data.todayCounts.Sakit + '</div></div>' +
      '      <div class="stat-box"><div class="stat-label">Alpa</div><div class="stat-value">' + data.todayCounts.Alpa + '</div></div>' +
      '      <div class="stat-box"><div class="stat-label">Izin Menunggu</div><div class="stat-value">' + data.pendingLeavesCount + '</div></div>' +
      '      <div class="stat-box"><div class="stat-label">SPP Menunggu ACC</div><div class="stat-value">' + (data.pendingSppCount || 0) + '</div></div>' +
      '    </div>' +
      '  </section>' +
      '  <section class="grid-cards">' +
      '    <div class="card card-interactive">' +
      '      <h3 class="card-title">Pembayaran SPP</h3>' +
      '      <p class="muted">Ada <strong>' + (data.pendingSppCount || 0) + '</strong> bukti pembayaran SPP menunggu ACC.</p>' +
      '      <button type="button" class="btn btn-primary btn-sm" data-goto="#/admin/spp">Tinjau SPP</button>' +
      '    </div>' +
      '    <div class="card card-interactive">' +
      '      <h3 class="card-title">Surat Peringatan (SP)</h3>' +
      '      <p class="muted">Ada <strong>' + (data.needSpList ? data.needSpList.length : 0) + '</strong> siswa masuk daftar Perlu SP.</p>' +
      '      <button type="button" class="btn btn-primary btn-sm" data-goto="#/admin/sp">Kelola SP</button>' +
      '    </div>' +
      '    <div class="card card-interactive">' +
      '      <h3 class="card-title">Persetujuan Izin</h3>' +
      '      <p class="muted">Ada <strong>' + data.pendingLeavesCount + '</strong> pengajuan izin menunggu ditinjau.</p>' +
      '      <button type="button" class="btn btn-outline btn-sm" data-goto="#/admin/izin">Tinjau Izin</button>' +
      '    </div>' +
      '    <div class="card card-interactive">' +
      '      <h3 class="card-title">Rekap Bulanan &amp; CSV</h3>' +
      '      <p class="muted">Lihat rekap bulanan per siswa atau saring batas kuota, lalu unduh CSV.</p>' +
      '      <button type="button" class="btn btn-outline btn-sm" data-goto="#/admin/rekap">Buka Rekap</button>' +
      '    </div>' +
      '  </section>' +
      // A9: Daftar siswa mencapai atau melebihi batas Alpa/Izin bulan ini
      '  <section class="card">' +
      '    <h2 class="card-title">Siswa Mencapai / Melebihi Batas Bulan Ini (' + app.escapeHtml(data.currentMonth) + ')</h2>' +
      (data.limitAlerts && data.limitAlerts.length
        ? '<div class="table-wrap"><table class="table"><thead><tr><th>ID</th><th>Nama</th><th>Alpa</th><th>Izin</th><th>Keterangan</th></tr></thead><tbody>' +
          data.limitAlerts
            .map(function (item) {
              var badges = [];
              if (item.alpaState === 'exceeded') badges.push('<span class="badge badge-alpa">Melebihi batas Alpa</span>');
              else if (item.alpaState === 'warning') badges.push('<span class="badge badge-terlambat">Mencapai batas Alpa</span>');
              if (item.izinState === 'exceeded') badges.push('<span class="badge badge-alpa">Melebihi batas Izin</span>');
              else if (item.izinState === 'warning') badges.push('<span class="badge badge-terlambat">Mencapai batas Izin</span>');
              return (
                '<tr>' +
                '  <td><code>' + app.escapeHtml(item.id) + '</code></td>' +
                '  <td><strong>' + app.escapeHtml(item.name) + '</strong><br /><span class="muted" style="font-size:0.8rem;">' + app.escapeHtml(item.kelas) + '</span></td>' +
                '  <td>' + item.alpaCount + ' / ' + item.batasAlpa + '</td>' +
                '  <td>' + item.izinCount + ' / ' + item.batasIzin + '</td>' +
                '  <td><div style="display:flex;gap:6px;flex-wrap:wrap;">' + badges.join('') + '</div></td>' +
                '</tr>'
              );
            })
            .join('') +
          '</tbody></table></div>'
        : '<p class="muted" style="margin:0;">Belum ada siswa yang mencapai atau melewati batas Alpa/Izin bulan ini.</p>') +
      '  </section>' +
      '</div>';

    contentEl.querySelectorAll('[data-goto]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        global.location.hash = btn.getAttribute('data-goto');
      });
    });
  }

  // Modal Tambah / Ubah Pengguna
  function openUserModal(app, existingUser, programsList, onSaved) {
    var isEdit = Boolean(existingUser);
    var backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';

    var programs = Array.isArray(programsList) && programsList.length ? programsList.slice() : ['Tokyo Class'];
    var currentKelas = isEdit ? String(existingUser.kelas || '').trim() : '';
    var kelasParts = currentKelas ? currentKelas.split(/\s*\/\s*/) : [];
    var currentProg = isEdit ? (kelasParts[0] || programs[0]) : programs[0];
    var currentBatch = isEdit ? (kelasParts.length > 1 ? kelasParts.slice(1).join(' / ') : '') : 'Batch 1';

    if (currentProg && programs.indexOf(currentProg) === -1) {
      programs.push(currentProg);
    }
    var programOptionsHtml = programs
      .map(function (p) {
        return '<option value="' + app.escapeHtml(p) + '"' + (p === currentProg ? ' selected' : '') + '>' + app.escapeHtml(p) + '</option>';
      })
      .join('');

    var batches = ['', 'Batch 1', 'Batch 2', 'Batch 3', 'Batch 4', 'Batch 5'];
    if (currentBatch && batches.indexOf(currentBatch) === -1) {
      batches.push(currentBatch);
    }
    var batchOptionsHtml = batches
      .map(function (b) {
        var label = b ? b : 'Tanpa Batch';
        return '<option value="' + app.escapeHtml(b) + '"' + (b === currentBatch ? ' selected' : '') + '>' + app.escapeHtml(label) + '</option>';
      })
      .join('');

    backdrop.innerHTML =
      '<div class="modal-card" role="dialog" aria-modal="true">' +
      '  <h3 class="card-title" style="margin-top:0;">' + (isEdit ? 'Ubah Akun' : 'Tambah Akun Baru') + '</h3>' +
      '  <div id="user-modal-err" class="alert alert-error" style="display:none;"></div>' +
      '  <form id="user-modal-form">' +
      '    <div class="form-group">' +
      '      <label class="form-label" for="u-id">ID Pengguna</label>' +
      '      <input id="u-id" class="form-control" type="text" value="' + (isEdit ? app.escapeHtml(existingUser.id) : '') + '" ' + (isEdit ? 'disabled' : 'required') + ' placeholder="Contoh: 2026006 atau G002" />' +
      '    </div>' +
      '    <div class="form-group">' +
      '      <label class="form-label" for="u-name">Nama Lengkap</label>' +
      '      <input id="u-name" class="form-control" type="text" value="' + (isEdit ? app.escapeHtml(existingUser.name) : '') + '" required />' +
      '    </div>' +
      '    <div class="grid-auto">' +
      '      <div class="form-group">' +
      '        <label class="form-label" for="u-role">Peran</label>' +
      '        <select id="u-role" class="form-control">' +
      '          <option value="siswa" ' + (!isEdit || existingUser.role === 'siswa' ? 'selected' : '') + '>Siswa</option>' +
      '          <option value="guru" ' + (isEdit && existingUser.role === 'guru' ? 'selected' : '') + '>Guru</option>' +
      '          <option value="admin" ' + (isEdit && existingUser.role === 'admin' ? 'selected' : '') + '>Admin</option>' +
      '        </select>' +
      '      </div>' +
      '      <div class="form-group">' +
      '        <label class="form-label" for="u-kelas">Program / Kelas</label>' +
      '        <select id="u-kelas" class="form-control">' + programOptionsHtml + '</select>' +
      '      </div>' +
      '      <div class="form-group">' +
      '        <label class="form-label" for="u-batch">Batch</label>' +
      '        <select id="u-batch" class="form-control">' + batchOptionsHtml + '</select>' +
      '      </div>' +
      '    </div>' +
      (!isEdit
        ? '<div class="form-group"><label class="form-label" for="u-pin">PIN Awal (6 angka)</label><input id="u-pin" class="form-control" type="text" inputmode="numeric" maxlength="6" value="123456" required /></div>'
        : '<p class="muted" style="font-size:0.82rem;margin:0 0 12px;">Hanya kolom yang Anda ubah yang akan diperbarui. PIN, status ganti PIN, dan ikatan HP pengguna tetap aman tidak berubah.</p>') +
      '    <div style="display:flex;gap:8px;justify-content:flex-end;">' +
      '      <button type="button" id="btn-cancel-user" class="btn btn-outline">Batal</button>' +
      '      <button type="submit" class="btn btn-primary">Simpan</button>' +
      '    </div>' +
      '  </form>' +
      '</div>';

    document.body.appendChild(backdrop);

    function closeModal() {
      if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
    }

    document.getElementById('btn-cancel-user').addEventListener('click', closeModal);
    backdrop.addEventListener('click', function (e) {
      if (e.target === backdrop) closeModal();
    });

    document.getElementById('user-modal-form').addEventListener('submit', async function (e) {
      e.preventDefault();
      var errEl = document.getElementById('user-modal-err');
      errEl.style.display = 'none';
      try {
        var selectedProg = document.getElementById('u-kelas').value.trim();
        var selectedBatch = document.getElementById('u-batch').value.trim();
        var combinedKelas = selectedBatch ? (selectedProg + ' / ' + selectedBatch) : selectedProg;

        if (isEdit) {
          var updatePayload = { id: existingUser.id };
          var newName = document.getElementById('u-name').value.trim();
          var newRole = document.getElementById('u-role').value;
          if (newName !== String(existingUser.name || '').trim()) {
            updatePayload.name = newName;
          }
          if (newRole !== String(existingUser.role || '')) {
            updatePayload.role = newRole;
          }
          if (combinedKelas !== String(existingUser.kelas || '').trim()) {
            updatePayload.kelas = combinedKelas;
          }
          if (Object.keys(updatePayload).length === 1) {
            closeModal();
            app.showToast('Tidak ada perubahan data.', 'info');
            return;
          }
          await global.ATS_API.updateUser(updatePayload);
          app.showToast('Data akun diperbarui tanpa mengubah PIN/HP.', 'success');
        } else {
          await global.ATS_API.createUser({
            id: document.getElementById('u-id').value,
            name: document.getElementById('u-name').value,
            role: document.getElementById('u-role').value,
            kelas: combinedKelas,
            pin: document.getElementById('u-pin').value
          });
          app.showToast('Akun baru berhasil dibuat.', 'success');
        }
        closeModal();
        await onSaved();
      } catch (err) {
        errEl.textContent = err.message || 'Gagal menyimpan akun.';
        errEl.style.display = 'block';
      }
    });
  }

  function parseCsvText(text) {
    var lines = String(text || '')
      .replace(/^\uFEFF/, '')
      .split(/\r?\n/)
      .filter(function (l) {
        return l.trim().length > 0;
      });
    if (lines.length < 2) return [];
    var sep = lines[0].indexOf(';') !== -1 && lines[0].indexOf(',') === -1 ? ';' : ',';
    var headers = lines[0].split(sep).map(function (h) {
      return h.trim().replace(/^"|"$/g, '').toLowerCase();
    });
    return lines.slice(1).map(function (line) {
      var cols = line.split(sep).map(function (c) {
        return c.trim().replace(/^"|"$/g, '');
      });
      var obj = {};
      headers.forEach(function (h, i) {
        obj[h] = cols[i] || '';
      });
      return obj;
    });
  }

  function normalizeImportedRows(rawRows) {
    return rawRows.map(function (r) {
      var lower = {};
      Object.keys(r || {}).forEach(function (k) {
        lower[String(k).trim().toLowerCase()] = r[k];
      });
      var id = String(lower.id || lower.nis || lower.kode || '').trim().toUpperCase();
      var name = String(lower.nama || lower.name || lower['nama lengkap'] || '').trim();
      var kelas = String(lower.kelas || lower.class || '').trim() || 'Tokyo Class / Batch 1';
      var pin = String(lower.pin || lower['pin awal'] || '123456').trim() || '123456';
      return { id: id, name: name, kelas: kelas, pin: pin };
    });
  }

  function openImportExcelModal(app, existingUsers, onImported) {
    var backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    var parsedRows = [];

    backdrop.innerHTML =
      '<div class="modal-card" style="max-width:580px;" role="dialog" aria-modal="true">' +
      '  <h3 class="card-title" style="margin-top:0;">Import Siswa dari Excel / CSV</h3>' +
      '  <p class="muted" style="margin-top:0;">Kolom yang didukung: <code>ID</code> (atau <code>NIS</code>), <code>Nama</code>, <code>Kelas</code>, <code>PIN</code> (opsional, default <code>123456</code>).</p>' +
      '  <div style="margin-bottom:12px;">' +
      '    <button type="button" id="btn-dl-template" class="btn btn-outline btn-sm">Unduh Template Excel (.xlsx)</button>' +
      '  </div>' +
      '  <div class="form-group">' +
      '    <label class="form-label" for="import-file">Pilih File (.xlsx, .xls, .csv)</label>' +
      '    <input id="import-file" class="form-control" type="file" accept=".xlsx,.xls,.csv" />' +
      '  </div>' +
      '  <div id="import-err" class="alert alert-error" style="display:none;"></div>' +
      '  <div id="import-preview" style="display:none;margin-bottom:14px;">' +
      '    <p id="import-summary" class="muted" style="margin:0 0 8px;"></p>' +
      '    <div class="table-wrap" style="max-height:220px;overflow-y:auto;">' +
      '      <table class="table" style="min-width:400px;">' +
      '        <thead><tr><th>ID</th><th>Nama</th><th>Kelas</th><th>PIN</th><th>Status</th></tr></thead>' +
      '        <tbody id="import-preview-body"></tbody>' +
      '      </table>' +
      '    </div>' +
      '  </div>' +
      '  <div style="display:flex;gap:8px;justify-content:flex-end;">' +
      '    <button type="button" id="btn-cancel-import" class="btn btn-outline">Batal</button>' +
      '    <button type="button" id="btn-confirm-import" class="btn btn-primary" disabled>Import Siswa</button>' +
      '  </div>' +
      '</div>';

    document.body.appendChild(backdrop);

    function closeModal() {
      if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
    }

    document.getElementById('btn-cancel-import').addEventListener('click', closeModal);
    backdrop.addEventListener('click', function (e) {
      if (e.target === backdrop) closeModal();
    });

    document.getElementById('btn-dl-template').addEventListener('click', function () {
      var sample = [
        { ID: '2026006', Nama: 'Fajar Nugroho', Kelas: 'Tokyo Class / Batch 1', PIN: '123456' },
        { ID: '2026007', Nama: 'Gita Savitri', Kelas: 'Tokyo Class / Batch 2', PIN: '123456' }
      ];
      if (typeof global.XLSX !== 'undefined') {
        var ws = global.XLSX.utils.json_to_sheet(sample);
        var wb = global.XLSX.utils.book_new();
        global.XLSX.utils.book_append_sheet(wb, ws, 'Siswa');
        global.XLSX.writeFile(wb, 'template-import-siswa-ats.xlsx');
      } else {
        var csv = 'ID,Nama,Kelas,PIN\r\n2026006,Fajar Nugroho,Tokyo Class / Batch 1,123456\r\n2026007,Gita Savitri,Tokyo Class / Batch 2,123456\r\n';
        var blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = 'template-import-siswa-ats.csv';
        a.click();
        URL.revokeObjectURL(url);
      }
    });

    document.getElementById('import-file').addEventListener('change', function (e) {
      var file = e.target.files && e.target.files[0];
      var errEl = document.getElementById('import-err');
      var previewEl = document.getElementById('import-preview');
      var confirmBtn = document.getElementById('btn-confirm-import');
      errEl.style.display = 'none';
      previewEl.style.display = 'none';
      confirmBtn.disabled = true;
      parsedRows = [];

      if (!file) return;

      var existingMap = {};
      existingUsers.forEach(function (u) {
        existingMap[u.id.toUpperCase()] = true;
      });

      var reader = new FileReader();
      var isCsv = file.name.toLowerCase().endsWith('.csv');

      reader.onload = function (ev) {
        try {
          var rawRows = [];
          if (isCsv && typeof global.XLSX === 'undefined') {
            rawRows = parseCsvText(ev.target.result);
          } else if (typeof global.XLSX !== 'undefined') {
            var data = new Uint8Array(ev.target.result);
            var wb = global.XLSX.read(data, { type: 'array' });
            var firstSheet = wb.SheetNames[0];
            rawRows = global.XLSX.utils.sheet_to_json(wb.Sheets[firstSheet], { defval: '' });
          } else {
            throw new Error('Library Excel belum termuat. Gunakan file .csv atau periksa koneksi internet.');
          }

          parsedRows = normalizeImportedRows(rawRows);
          if (!parsedRows.length) {
            throw new Error('File kosong atau format kolom tidak sesuai.');
          }

          var validCount = 0;
          var seenInFile = {};
          var bodyHtml = parsedRows
            .map(function (r) {
              var reason = '';
              if (!r.id || !r.name) reason = 'ID/Nama kosong';
              else if (!/^\d{6}$/.test(r.pin)) reason = 'PIN bukan 6 angka';
              else if (existingMap[r.id] || seenInFile[r.id]) reason = 'ID duplikat';

              if (!reason) {
                seenInFile[r.id] = true;
                validCount++;
              }
              return (
                '<tr>' +
                '  <td><code>' + app.escapeHtml(r.id || '-') + '</code></td>' +
                '  <td>' + app.escapeHtml(r.name || '-') + '</td>' +
                '  <td>' + app.escapeHtml(r.kelas) + '</td>' +
                '  <td><code>' + app.escapeHtml(r.pin) + '</code></td>' +
                '  <td>' +
                (reason
                  ? '<span class="badge badge-alpa">' + app.escapeHtml(reason) + '</span>'
                  : '<span class="badge badge-hadir">Siap</span>') +
                '  </td>' +
                '</tr>'
              );
            })
            .join('');

          document.getElementById('import-summary').innerHTML =
            'Ditemukan <strong>' + parsedRows.length + '</strong> baris · Siap diimpor: <strong>' + validCount + '</strong> siswa.';
          document.getElementById('import-preview-body').innerHTML = bodyHtml;
          previewEl.style.display = 'block';
          confirmBtn.disabled = validCount === 0;
          confirmBtn.textContent = 'Import ' + validCount + ' Siswa';
        } catch (err) {
          errEl.textContent = err.message || 'Gagal membaca file Excel/CSV.';
          errEl.style.display = 'block';
        }
      };

      if (isCsv && typeof global.XLSX === 'undefined') {
        reader.readAsText(file);
      } else {
        reader.readAsArrayBuffer(file);
      }
    });

    document.getElementById('btn-confirm-import').addEventListener('click', async function () {
      var confirmBtn = document.getElementById('btn-confirm-import');
      confirmBtn.disabled = true;
      confirmBtn.textContent = 'Mengimpor...';
      try {
        var res = await global.ATS_API.importStudents(parsedRows);
        closeModal();
        app.showToast('Berhasil import ' + res.added + ' siswa' + (res.skipped ? ' (' + res.skipped + ' dilewati).' : '.'), 'success');
        await onImported();
      } catch (err) {
        var errEl = document.getElementById('import-err');
        errEl.textContent = err.message || 'Gagal mengimpor siswa.';
        errEl.style.display = 'block';
        confirmBtn.disabled = false;
      }
    });
  }

  // A2 & A3: Kelola Pengguna, Reset PIN, Reset Ikatan HP (terpisah tab Siswa / Guru / Admin + filter Program & Batch)
  function renderPengguna(contentEl, app, session, data, refresh) {
    var activeRoleTab = renderPengguna._roleTab || 'siswa';
    var filterProgram = renderPengguna._programFilter || 'ALL';
    var filterBatch = renderPengguna._batchFilter || 'ALL';

    var pbOpts = collectProgramBatchOptions(data.users, data.programs);
    var siswaCount = data.users.filter(function (u) { return u.role === 'siswa'; }).length;
    var guruCount = data.users.filter(function (u) { return u.role === 'guru'; }).length;
    var adminCount = data.users.filter(function (u) { return u.role === 'admin'; }).length;

    var filteredUsers = data.users
      .filter(function (u) {
        if (activeRoleTab !== 'ALL' && u.role !== activeRoleTab) return false;
        return matchesProgramBatch(u.kelas, filterProgram, filterBatch);
      })
      .sort(function (a, b) {
        var ka = String(a.kelas || '').localeCompare(String(b.kelas || ''));
        if (ka !== 0) return ka;
        return String(a.name || '').localeCompare(String(b.name || ''));
      });

    var rows = filteredUsers
      .map(function (u) {
        var isSelf = u.id === session.user.id;
        return (
          '<tr>' +
          '  <td><code>' + app.escapeHtml(u.id) + '</code></td>' +
          '  <td><strong>' + app.escapeHtml(u.name) + '</strong><br /><span class="muted" style="font-size:0.8rem;">' + app.escapeHtml(u.kelas || '-') + '</span></td>' +
          '  <td>' + app.escapeHtml(u.role.toUpperCase()) + '</td>' +
          '  <td><span class="' + (u.active ? 'badge badge-hadir' : 'badge badge-alpa') + '">' + (u.active ? 'Aktif' : 'Nonaktif') + '</span></td>' +
          '  <td>' + (u.boundDeviceId ? '<code>' + app.escapeHtml(u.boundDeviceId) + '</code>' : '<span class="muted">Belum</span>') + '</td>' +
          '  <td>' +
          '    <div style="display:flex;gap:6px;flex-wrap:wrap;">' +
          '      <button type="button" class="btn btn-outline btn-sm btn-edit-user" data-id="' + app.escapeHtml(u.id) + '">Ubah</button>' +
          '      <button type="button" class="btn btn-outline btn-sm btn-reset-pin" data-id="' + app.escapeHtml(u.id) + '">Reset PIN</button>' +
          (u.role === 'siswa'
            ? '<button type="button" class="btn btn-outline btn-sm btn-reset-hp" data-id="' + app.escapeHtml(u.id) + '">Reset HP</button>'
            : '') +
          (!isSelf
            ? '<button type="button" class="btn ' + (u.active ? 'btn-danger' : 'btn-primary') + ' btn-sm btn-toggle-active" data-id="' + app.escapeHtml(u.id) + '" data-active="' + (u.active ? '1' : '0') + '">' + (u.active ? 'Nonaktifkan' : 'Aktifkan') + '</button>'
            : '') +
          '    </div>' +
          '  </td>' +
          '</tr>'
        );
      })
      .join('');

    contentEl.innerHTML =
      '<div class="card">' +
      '  <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px;">' +
      '    <h2 class="card-title" style="margin:0;">Kelola Pengguna</h2>' +
      '    <div style="display:flex;gap:8px;flex-wrap:wrap;">' +
      '      <button type="button" id="btn-export-users" class="btn btn-outline btn-sm">Ekspor Excel</button>' +
      '      <button type="button" id="btn-import-excel" class="btn btn-outline btn-sm">Import Excel</button>' +
      '      <button type="button" id="btn-add-user" class="btn btn-primary btn-sm">+ Tambah Akun</button>' +
      '    </div>' +
      '  </div>' +
      '  <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">' +
      '    <button type="button" class="btn btn-sm ' + (activeRoleTab === 'siswa' ? 'btn-primary' : 'btn-outline') + ' btn-role-tab" data-roletab="siswa">Siswa (' + siswaCount + ')</button>' +
      '    <button type="button" class="btn btn-sm ' + (activeRoleTab === 'guru' ? 'btn-primary' : 'btn-outline') + ' btn-role-tab" data-roletab="guru">Guru (' + guruCount + ')</button>' +
      '    <button type="button" class="btn btn-sm ' + (activeRoleTab === 'admin' ? 'btn-primary' : 'btn-outline') + ' btn-role-tab" data-roletab="admin">Admin (' + adminCount + ')</button>' +
      '    <button type="button" class="btn btn-sm ' + (activeRoleTab === 'ALL' ? 'btn-primary' : 'btn-outline') + ' btn-role-tab" data-roletab="ALL">Semua (' + data.users.length + ')</button>' +
      '  </div>' +
      '  <div class="grid-auto" style="margin-bottom:14px;">' +
      '    <div class="form-group" style="margin:0;">' +
      '      <label class="form-label" for="pengguna-program-filter">Filter Program / Kelas</label>' +
      '      <select id="pengguna-program-filter" class="form-control">' + buildProgramOptionsHtml(app, pbOpts.programs, filterProgram) + '</select>' +
      '    </div>' +
      '    <div class="form-group" style="margin:0;">' +
      '      <label class="form-label" for="pengguna-batch-filter">Filter Batch</label>' +
      '      <select id="pengguna-batch-filter" class="form-control">' + buildBatchOptionsHtml(app, pbOpts.batches, filterBatch) + '</select>' +
      '    </div>' +
      '  </div>' +
      '  <div class="table-wrap">' +
      '    <table class="table">' +
      '      <thead><tr><th>ID</th><th>Nama &amp; Program</th><th>Peran</th><th>Status</th><th>HP Terikat</th><th>Aksi</th></tr></thead>' +
      '      <tbody>' + (rows || '<tr><td colspan="6" class="muted">Belum ada akun pada kategori ini.</td></tr>') + '</tbody>' +
      '    </table>' +
      '  </div>' +
      '</div>';

    contentEl.querySelectorAll('.btn-role-tab').forEach(function (btn) {
      btn.addEventListener('click', function () {
        renderPengguna._roleTab = btn.getAttribute('data-roletab');
        renderPengguna(contentEl, app, session, data, refresh);
      });
    });

    document.getElementById('pengguna-program-filter').addEventListener('change', function (e) {
      renderPengguna._programFilter = e.target.value;
      renderPengguna(contentEl, app, session, data, refresh);
    });

    document.getElementById('pengguna-batch-filter').addEventListener('change', function (e) {
      renderPengguna._batchFilter = e.target.value;
      renderPengguna(contentEl, app, session, data, refresh);
    });

    document.getElementById('btn-add-user').addEventListener('click', function () {
      openUserModal(app, null, data.programs, refresh);
    });

    document.getElementById('btn-import-excel').addEventListener('click', function () {
      openImportExcelModal(app, data.users, refresh);
    });

    document.getElementById('btn-export-users').addEventListener('click', async function () {
      if (!filteredUsers.length) {
        await app.showResultModal({
          type: 'error',
          title: 'Tidak Ada Data',
          message: 'Tidak ada akun pada tab ini untuk diekspor.'
        });
        return;
      }
      var exportRows = filteredUsers.map(function (u) {
        return {
          ID: u.id,
          Nama: u.name,
          Program: u.kelas || '-',
          Peran: String(u.role || '').toUpperCase(),
          'PIN / Kata Sandi': u.pin || '-',
          Status: u.active ? 'Aktif' : 'Nonaktif',
          'Wajib Ganti PIN': u.mustChangePin ? 'Ya' : 'Tidak'
        };
      });
      var fileLabel = activeRoleTab === 'ALL' ? 'semua-pengguna' : activeRoleTab;
      if (typeof global.XLSX !== 'undefined') {
        var ws = global.XLSX.utils.json_to_sheet(exportRows);
        var wb = global.XLSX.utils.book_new();
        global.XLSX.utils.book_append_sheet(wb, ws, 'Pengguna');
        global.XLSX.writeFile(wb, 'data-akun-' + fileLabel + '-ats.xlsx');
      } else {
        var headers = ['ID', 'Nama', 'Program', 'Peran', 'PIN / Kata Sandi', 'Status', 'Wajib Ganti PIN'];
        var lines = [headers.join(',')];
        exportRows.forEach(function (r) {
          lines.push(
            [
              r.ID,
              '"' + String(r.Nama).replace(/"/g, '""') + '"',
              '"' + String(r.Program).replace(/"/g, '""') + '"',
              r.Peran,
              '"' + String(r['PIN / Kata Sandi']).replace(/"/g, '""') + '"',
              r.Status,
              r['Wajib Ganti PIN']
            ].join(',')
          );
        });
        var blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = 'data-akun-' + fileLabel + '-ats.csv';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }
      await app.showResultModal({
        type: 'success',
        title: 'Ekspor Berhasil',
        message: 'Berhasil mengekspor ' + exportRows.length + ' akun (beserta ID & PIN/kata sandi).'
      });
    });

    contentEl.querySelectorAll('.btn-edit-user').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var uid = btn.getAttribute('data-id');
        var u = data.users.find(function (x) {
          return x.id === uid;
        });
        if (u) openUserModal(app, u, data.programs, refresh);
      });
    });

    contentEl.querySelectorAll('.btn-reset-pin').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        var uid = btn.getAttribute('data-id');
        var ok = await app.showConfirm({
          title: 'Reset PIN Pengguna?',
          message: 'PIN akun ' + uid + ' akan dikembalikan ke PIN awal.',
          confirmText: 'Ya, Reset PIN',
          danger: true
        });
        if (!ok) return;
        var pin = await global.ATS_API.resetUserPin(uid);
        app.showToast('PIN ' + uid + ' direset ke ' + pin + '.', 'success');
        await refresh();
      });
    });

    contentEl.querySelectorAll('.btn-reset-hp').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        var uid = btn.getAttribute('data-id');
        var ok = await app.showConfirm({
          title: 'Reset Ikatan HP?',
          message: 'Ikatan perangkat untuk akun ' + uid + ' akan dilepas agar siswa bisa login dari HP baru.',
          confirmText: 'Ya, Lepas Ikatan HP',
          danger: true
        });
        if (!ok) return;
        await global.ATS_API.resetUserDevice(uid);
        app.showToast('Ikatan HP ' + uid + ' berhasil direset.', 'success');
        await refresh();
      });
    });

    contentEl.querySelectorAll('.btn-toggle-active').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        var uid = btn.getAttribute('data-id');
        var currentlyActive = btn.getAttribute('data-active') === '1';
        var ok = await app.showConfirm({
          title: currentlyActive ? 'Nonaktifkan Akun?' : 'Aktifkan Akun?',
          message: currentlyActive
            ? 'Akun ' + uid + ' tidak akan bisa login selama dinonaktifkan.'
            : 'Akun ' + uid + ' akan diaktifkan kembali dan bisa login.',
          confirmText: currentlyActive ? 'Ya, Nonaktifkan' : 'Ya, Aktifkan',
          danger: currentlyActive
        });
        if (!ok) return;
        await global.ATS_API.updateUser({ id: uid, active: !currentlyActive });
        app.showToast('Status akun ' + uid + ' diperbarui.', 'success');
        await refresh();
      });
    });
  }

  // A4 & A8: Data Absensi dengan Pencarian, Filter & Pengelompokan Tanggal (terpisah Siswa & Guru)
  function renderAbsensi(contentEl, app, session, data, refresh) {
    var activeAbsensiTab = renderAbsensi._tab || 'siswa';
    var selectedDate = renderAbsensi._date || 'ALL';
    var siswaAttCount = data.attendanceList.filter(function (a) { return a.userRole === 'siswa'; }).length;
    var guruAttCount = data.attendanceList.filter(function (a) { return a.userRole === 'guru'; }).length;

    var dateSet = {};
    data.attendanceList.forEach(function (a) {
      if (a.userRole === activeAbsensiTab && a.date) {
        dateSet[a.date] = true;
      }
    });
    var availableDates = Object.keys(dateSet).sort().reverse();
    if (selectedDate !== 'ALL' && availableDates.indexOf(selectedDate) === -1) {
      selectedDate = 'ALL';
      renderAbsensi._date = 'ALL';
    }

    var dateOptionsHtml =
      '<option value="ALL"' + (selectedDate === 'ALL' ? ' selected' : '') + '>Semua Tanggal</option>' +
      availableDates
        .map(function (d) {
          return '<option value="' + app.escapeHtml(d) + '"' + (selectedDate === d ? ' selected' : '') + '>' + app.escapeHtml(d) + '</option>';
        })
        .join('');

    contentEl.innerHTML =
      '<div class="stack-md">' +
      '  <section class="card">' +
      '    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px;">' +
      '      <h2 class="card-title" style="margin:0;">Data Absensi</h2>' +
      '      <div style="display:flex;gap:8px;flex-wrap:wrap;flex:1 1 300px;justify-content:flex-end;">' +
      '        <select id="absensi-date-filter" class="form-control" style="max-width:190px;">' + dateOptionsHtml + '</select>' +
      '        <input id="search-absensi" class="form-control" style="max-width:250px;" type="search" placeholder="Cari nama, ID, status..." />' +
      '      </div>' +
      '    </div>' +
      '    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">' +
      '      <button type="button" class="btn btn-sm ' + (activeAbsensiTab === 'siswa' ? 'btn-primary' : 'btn-outline') + ' btn-absensi-tab" data-atab="siswa">Absensi Siswa (' + siswaAttCount + ')</button>' +
      '      <button type="button" class="btn btn-sm ' + (activeAbsensiTab === 'guru' ? 'btn-primary' : 'btn-outline') + ' btn-absensi-tab" data-atab="guru">Absensi Guru (' + guruAttCount + ')</button>' +
      '    </div>' +
      '    <div id="absensi-grouped-list" class="stack-md"></div>' +
      '  </section>' +
      '  <section class="card">' +
      '    <h2 class="card-title">Riwayat Koreksi Status</h2>' +
      '    <div class="table-wrap">' +
      '      <table class="table">' +
      '        <thead><tr><th>Waktu</th><th>Pengubah</th><th>Siswa / Tgl</th><th>Lama &rarr; Baru</th><th>Alasan</th></tr></thead>' +
      '        <tbody>' +
      (data.correctionLogs.length
        ? data.correctionLogs
            .map(function (c) {
              return (
                '<tr>' +
                '  <td>' + app.escapeHtml(c.changedAt.replace('T', ' ').slice(0, 16)) + '</td>' +
                '  <td>' + app.escapeHtml(c.changedBy) + '</td>' +
                '  <td><code>' + app.escapeHtml(c.studentId) + '</code> · ' + app.escapeHtml(c.date) + '</td>' +
                '  <td>' + app.escapeHtml(c.oldValue) + ' &rarr; <strong>' + app.escapeHtml(c.newValue) + '</strong></td>' +
                '  <td>' + app.escapeHtml(c.reason) + '</td>' +
                '</tr>'
              );
            })
            .join('')
        : '<tr><td colspan="5" class="muted">Belum ada riwayat koreksi.</td></tr>') +
      '        </tbody>' +
      '      </table>' +
      '    </div>' +
      '  </section>' +
      '</div>';

    var groupedContainer = document.getElementById('absensi-grouped-list');
    var searchInput = document.getElementById('search-absensi');
    var dateSelect = document.getElementById('absensi-date-filter');

    function renderRows(query) {
      var q = String(query || '').trim().toLowerCase();
      var dateVal = dateSelect.value || 'ALL';
      var filtered = data.attendanceList.filter(function (a) {
        if (a.userRole !== activeAbsensiTab) return false;
        if (dateVal !== 'ALL' && a.date !== dateVal) return false;
        if (!q) return true;
        return (
          a.userName.toLowerCase().indexOf(q) !== -1 ||
          a.userId.toLowerCase().indexOf(q) !== -1 ||
          a.date.indexOf(q) !== -1 ||
          a.status.toLowerCase().indexOf(q) !== -1
        );
      });

      if (!filtered.length) {
        groupedContainer.innerHTML = '<p class="muted" style="margin:0;">Tidak ada data yang cocok.</p>';
        return;
      }

      var groups = {};
      var groupDates = [];
      filtered.forEach(function (r) {
        var d = r.date || '-';
        if (!groups[d]) {
          groups[d] = [];
          groupDates.push(d);
        }
        groups[d].push(r);
      });
      groupDates.sort().reverse();

      groupedContainer.innerHTML = groupDates
        .map(function (d) {
          var lateItems = groups[d].filter(function (x) { return x.status === 'Terlambat'; });
          var rowsHtml = groups[d]
            .map(function (r) {
              var aksiHtml =
                r.status === 'Terlambat'
                  ? '<button type="button" class="btn btn-primary btn-sm btn-fix-hadir" data-uid="' + app.escapeHtml(r.userId) + '" data-date="' + app.escapeHtml(r.date) + '" data-name="' + app.escapeHtml(r.userName) + '">Ubah ke Hadir</button>'
                  : '<span class="muted">-</span>';
              return (
                '<tr>' +
                '  <td><strong>' + app.escapeHtml(r.userName) + '</strong><br /><span class="muted" style="font-size:0.8rem;">' + app.escapeHtml(r.userId) + '</span></td>' +
                '  <td><span class="' + statusBadgeClass(r.status) + '">' + app.escapeHtml(r.status) + '</span></td>' +
                '  <td>' + app.escapeHtml(r.checkInTime || '-') + '</td>' +
                '  <td>' + app.escapeHtml(r.checkOutTime || '-') + '</td>' +
                '  <td>' + app.escapeHtml(r.note || '-') + '</td>' +
                '  <td>' + aksiHtml + '</td>' +
                '</tr>'
              );
            })
            .join('');

          return (
            '<div style="border:1px solid var(--color-border);border-radius:var(--radius-sm);overflow:hidden;">' +
            '  <div style="background:var(--color-soft);padding:8px 12px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;border-bottom:1px solid var(--color-border);">' +
            '    <div><strong>Tanggal: ' + app.escapeHtml(d) + '</strong> · <span class="muted" style="font-size:0.84rem;">' + groups[d].length + ' data</span></div>' +
            (lateItems.length
              ? '<button type="button" class="btn btn-outline btn-sm btn-fix-all-hadir-date" data-date="' + app.escapeHtml(d) + '">Ubah Semua Terlambat &rarr; Hadir (' + lateItems.length + ')</button>'
              : '') +
            '  </div>' +
            '  <div class="table-wrap" style="border:none;border-radius:0;">' +
            '    <table class="table">' +
            '      <thead><tr><th>ID / Nama</th><th>Status</th><th>Masuk</th><th>Pulang</th><th>Catatan</th><th>Aksi</th></tr></thead>' +
            '      <tbody>' + rowsHtml + '</tbody>' +
            '    </table>' +
            '  </div>' +
            '</div>'
          );
        })
        .join('');

      groupedContainer.querySelectorAll('.btn-fix-hadir').forEach(function (btn) {
        btn.addEventListener('click', async function () {
          var uid = btn.getAttribute('data-uid');
          var dt = btn.getAttribute('data-date');
          var uname = btn.getAttribute('data-name');
          var ok = await app.showConfirm({
            title: 'Ubah Status ke Hadir?',
            message: 'Status ' + uname + ' (' + uid + ') pada tanggal ' + dt + ' akan diubah dari Terlambat menjadi Hadir.',
            confirmText: 'Ya, Ubah ke Hadir'
          });
          if (!ok) return;
          btn.disabled = true;
          try {
            await global.ATS_API.correctStudentStatus({
              teacherId: session.user.id,
              studentId: uid,
              date: dt,
              newStatus: 'Hadir',
              reason: 'Hadir tepat waktu (koreksi Admin)'
            });
            app.showToast('Status ' + uname + ' diubah ke Hadir.', 'success');
            await refresh();
          } catch (err) {
            btn.disabled = false;
            await app.showResultModal({
              type: 'error',
              title: 'Gagal Mengubah Status',
              message: err.message || 'Gagal mengubah status.'
            });
          }
        });
      });

      groupedContainer.querySelectorAll('.btn-fix-all-hadir-date').forEach(function (btn) {
        btn.addEventListener('click', async function () {
          var dt = btn.getAttribute('data-date');
          var targets = (groups[dt] || []).filter(function (x) { return x.status === 'Terlambat'; });
          if (!targets.length) return;
          var ok = await app.showConfirm({
            title: 'Ubah Semua Terlambat ke Hadir?',
            message: 'Sebanyak ' + targets.length + ' akun berstatus Terlambat pada tanggal ' + dt + ' akan diubah menjadi Hadir.',
            confirmText: 'Ya, Ubah Semua (' + targets.length + ')'
          });
          if (!ok) return;
          btn.disabled = true;
          btn.textContent = 'Memproses...';
          var doneCount = 0;
          try {
            for (var i = 0; i < targets.length; i++) {
              await global.ATS_API.correctStudentStatus({
                teacherId: session.user.id,
                studentId: targets[i].userId,
                date: dt,
                newStatus: 'Hadir',
                reason: 'Hadir tepat waktu (koreksi massal Admin)'
              });
              doneCount++;
            }
            await app.showResultModal({
              type: 'success',
              title: 'Status Diperbarui',
              message: doneCount + ' akun pada tanggal ' + dt + ' berhasil diubah dari Terlambat menjadi Hadir.'
            });
            await refresh();
          } catch (err) {
            await app.showResultModal({
              type: 'error',
              title: 'Sebagian Gagal Diubah',
              message: 'Berhasil: ' + doneCount + '. Error: ' + (err.message || 'Gagal memperbarui.')
            });
            await refresh();
          }
        });
      });
    }

    contentEl.querySelectorAll('.btn-absensi-tab').forEach(function (btn) {
      btn.addEventListener('click', function () {
        renderAbsensi._tab = btn.getAttribute('data-atab');
        renderAbsensi._date = 'ALL';
        renderAbsensi(contentEl, app, session, data, refresh);
      });
    });

    dateSelect.addEventListener('change', function () {
      renderAbsensi._date = dateSelect.value;
      renderRows(searchInput.value);
    });

    renderRows('');
    searchInput.addEventListener('input', function () {
      renderRows(searchInput.value);
    });
  }

  // A5: Persetujuan Izin / Sakit
  function renderIzin(contentEl, app, session, data, refresh) {
    var listHtml = data.leaveRequests
      .map(function (lr) {
        var imgHtml = lr.proofDataUrl
          ? '<div style="margin-top:8px;"><img src="' + lr.proofDataUrl + '" alt="Bukti" style="max-width:160px;border-radius:8px;border:1px solid var(--color-border);" /></div>'
          : lr.proofName
          ? '<div class="muted" style="font-size:0.82rem;margin-top:4px;">Lampiran: ' + app.escapeHtml(lr.proofName) + '</div>'
          : '';

        var actions =
          lr.status === 'Menunggu'
            ? '<div style="display:flex;gap:8px;margin-top:10px;">' +
              '  <button type="button" class="btn btn-primary btn-sm btn-approve-izin" data-id="' + app.escapeHtml(lr.id) + '">Setujui</button>' +
              '  <button type="button" class="btn btn-danger btn-sm btn-reject-izin" data-id="' + app.escapeHtml(lr.id) + '">Tolak</button>' +
              '</div>'
            : '';

        return (
          '<div class="stat-box" style="background:var(--color-white);">' +
          '  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">' +
          '    <div><strong>' + app.escapeHtml(lr.userName) + '</strong> (' + app.escapeHtml(lr.userId) + ') · ' + app.escapeHtml(lr.type) + ' · ' + app.escapeHtml(lr.date) + '</div>' +
          '    <span class="' + statusBadgeClass(lr.status) + '">' + app.escapeHtml(lr.status) + '</span>' +
          '  </div>' +
          '  <p style="margin:6px 0 0;">' + app.escapeHtml(lr.reason) + '</p>' +
          imgHtml +
          actions +
          '</div>'
        );
      })
      .join('');

    contentEl.innerHTML =
      '<div class="card">' +
      '  <h2 class="card-title">Persetujuan Izin &amp; Sakit</h2>' +
      '  <div class="stack-md">' + (listHtml || '<p class="muted">Belum ada pengajuan izin.</p>') + '</div>' +
      '</div>';

    contentEl.querySelectorAll('.btn-approve-izin').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        var ok = await app.showConfirm({
          title: 'Setujui Pengajuan Izin?',
          message: 'Status kehadiran siswa pada tanggal tersebut akan tercatat sesuai izin/sakit.',
          confirmText: 'Ya, Setujui'
        });
        if (!ok) return;
        await global.ATS_API.reviewLeaveRequest({
          requestId: btn.getAttribute('data-id'),
          status: 'Disetujui',
          reviewerId: session.user.id
        });
        await app.showResultModal({
          type: 'success',
          title: 'Izin Disetujui',
          message: 'Pengajuan izin/sakit telah disetujui dan tercatat pada absensi siswa.'
        });
        await refresh();
      });
    });

    contentEl.querySelectorAll('.btn-reject-izin').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        var ok = await app.showConfirm({
          title: 'Tolak Pengajuan Izin?',
          message: 'Pengajuan izin ini akan ditandai sebagai Ditolak.',
          confirmText: 'Ya, Tolak',
          danger: true
        });
        if (!ok) return;
        await global.ATS_API.reviewLeaveRequest({
          requestId: btn.getAttribute('data-id'),
          status: 'Ditolak',
          reviewerId: session.user.id
        });
        await app.showResultModal({
          type: 'success',
          title: 'Izin Ditolak',
          message: 'Pengajuan izin/sakit telah ditandai sebagai Ditolak.'
        });
        await refresh();
      });
    });
  }

  // Pembayaran SPP: Rekap Tahunan per Siswa (klik user -> per bulan) & Antrean ACC
  function renderSppAdmin(contentEl, app, session, data, refresh) {
    var list = data.sppPayments || [];
    var students = (data.users || []).filter(function (u) {
      return u.role === 'siswa';
    });
    var monthsOrder = [
      'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
      'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
    ];
    var currentYear = String(new Date().getFullYear());
    var yearsSet = {};
    yearsSet[currentYear] = true;
    list.forEach(function (s) {
      if (s.tahun) yearsSet[String(s.tahun)] = true;
    });
    var yearOptions = Object.keys(yearsSet).sort().reverse();

    var state = (renderSppAdmin._state = renderSppAdmin._state || {
      tab: 'tahunan', // 'tahunan' | 'antrean'
      year: currentYear,
      selectedUserId: null,
      statusFilter: 'ALL',
      programFilter: 'ALL',
      batchFilter: 'ALL'
    });
    if (yearOptions.indexOf(state.year) === -1) {
      state.year = currentYear;
    }
    var pbOpts = collectProgramBatchOptions(students, data.programs);

    function bindSppActions(scopeEl) {
      scopeEl.querySelectorAll('.btn-approve-spp').forEach(function (btn) {
        btn.addEventListener('click', async function () {
          var ok = await app.showConfirm({
            title: 'ACC Pembayaran SPP?',
            message: 'Bukti pembayaran SPP ini akan ditandai sebagai Disetujui.',
            confirmText: 'Ya, ACC'
          });
          if (!ok) return;
          await global.ATS_API.reviewSppPayment({
            paymentId: btn.getAttribute('data-id'),
            status: 'Disetujui',
            reviewerId: session.user.id
          });
          await app.showResultModal({
            type: 'success',
            title: 'SPP Disetujui (ACC)',
            message: 'Status pembayaran SPP berhasil diubah menjadi Disetujui.'
          });
          await refresh();
        });
      });

      scopeEl.querySelectorAll('.btn-reject-spp').forEach(function (btn) {
        btn.addEventListener('click', async function () {
          var ok = await app.showConfirm({
            title: 'Tolak Pembayaran SPP?',
            message: 'Bukti pembayaran SPP ini akan ditandai sebagai Ditolak.',
            confirmText: 'Ya, Tolak',
            danger: true
          });
          if (!ok) return;
          await global.ATS_API.reviewSppPayment({
            paymentId: btn.getAttribute('data-id'),
            status: 'Ditolak',
            reviewerId: session.user.id
          });
          await app.showResultModal({
            type: 'success',
            title: 'SPP Ditolak',
            message: 'Status pembayaran SPP telah ditandai sebagai Ditolak.'
          });
          await refresh();
        });
      });
    }

    function renderProofImg(url) {
      if (!url) return '';
      return (
        '<div style="margin-top:8px;">' +
        '  <a href="' + app.escapeHtml(url) + '" target="_blank" rel="noopener" title="Klik untuk melihat ukuran penuh">' +
        '    <img src="' + app.escapeHtml(url) + '" alt="Bukti SPP" style="max-width:200px;border-radius:8px;border:1px solid var(--color-border);display:block;" />' +
        '  </a>' +
        '</div>'
      );
    }

    function renderMain() {
      var tabButtons =
        '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">' +
        '  <button type="button" id="spp-tab-tahunan" class="btn btn-sm ' + (state.tab === 'tahunan' ? 'btn-primary' : 'btn-outline') + '">Rekap Tahunan (Per Siswa)</button>' +
        '  <button type="button" id="spp-tab-antrean" class="btn btn-sm ' + (state.tab === 'antrean' ? 'btn-primary' : 'btn-outline') + '">Antrean &amp; Semua Bukti (' + (data.pendingSppCount || 0) + ' Menunggu)</button>' +
        '</div>';

      if (state.tab === 'antrean') {
        var filtered = list.filter(function (item) {
          return state.statusFilter === 'ALL' || item.status === state.statusFilter;
        });
        var itemsHtml = filtered.length
          ? filtered
              .map(function (spp) {
                var actions =
                  spp.status === 'Menunggu'
                    ? '<div style="display:flex;gap:8px;margin-top:10px;">' +
                      '  <button type="button" class="btn btn-primary btn-sm btn-approve-spp" data-id="' + app.escapeHtml(spp.id) + '">ACC / Setujui</button>' +
                      '  <button type="button" class="btn btn-danger btn-sm btn-reject-spp" data-id="' + app.escapeHtml(spp.id) + '">Tolak</button>' +
                      '</div>'
                    : '';
                return (
                  '<div class="stat-box" style="background:var(--color-white);">' +
                  '  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">' +
                  '    <div><strong>' + app.escapeHtml(spp.userName) + '</strong> (' + app.escapeHtml(spp.userId) + ') · ' + app.escapeHtml(spp.userKelas || '-') + '</div>' +
                  '    <span class="' + statusBadgeClass(spp.status) + '">' + app.escapeHtml(spp.status) + '</span>' +
                  '  </div>' +
                  '  <p style="margin:6px 0 0;font-size:0.9rem;">' +
                  '    Tanggal: <strong>' + app.escapeHtml(spp.hari) + ', ' + app.escapeHtml(spp.tanggal) + '</strong> · ' +
                  '    Bulan: <strong>' + app.escapeHtml(spp.bulan) + '</strong> · ' +
                  '    Tahun: <strong>' + app.escapeHtml(spp.tahun) + '</strong> · ' +
                  '    Jam Bayar: <strong>' + app.escapeHtml(spp.jamBayar) + '</strong>' +
                  '  </p>' +
                  renderProofImg(spp.proofDataUrl) +
                  actions +
                  '</div>'
                );
              })
              .join('')
          : '<p class="muted" style="margin:0;">Belum ada bukti pembayaran SPP untuk filter ini.</p>';

        contentEl.innerHTML =
          '<div class="card">' +
          '  <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px;">' +
          '    <h2 class="card-title" style="margin:0;">Persetujuan Pembayaran SPP</h2>' +
          '    <select id="spp-filter-status" class="form-control" style="max-width:210px;">' +
          '      <option value="ALL" ' + (state.statusFilter === 'ALL' ? 'selected' : '') + '>Semua Status</option>' +
          '      <option value="Menunggu" ' + (state.statusFilter === 'Menunggu' ? 'selected' : '') + '>Menunggu ACC</option>' +
          '      <option value="Disetujui" ' + (state.statusFilter === 'Disetujui' ? 'selected' : '') + '>Disetujui</option>' +
          '      <option value="Ditolak" ' + (state.statusFilter === 'Ditolak' ? 'selected' : '') + '>Ditolak</option>' +
          '    </select>' +
          '  </div>' +
          tabButtons +
          '  <div class="stack-md">' + itemsHtml + '</div>' +
          '</div>';

        document.getElementById('spp-filter-status').addEventListener('change', function (e) {
          state.statusFilter = e.target.value;
          renderMain();
        });
        bindSppActions(contentEl);
      } else if (state.selectedUserId) {
        // Tampilan Detail Per Bulan (Jan - Des) untuk 1 Siswa
        var stu = students.find(function (u) {
          return String(u.id) === String(state.selectedUserId);
        }) || { id: state.selectedUserId, name: state.selectedUserId, kelas: '-' };
        var userYearSpps = list.filter(function (s) {
          return String(s.userId) === String(stu.id) && String(s.tahun) === String(state.year);
        });

        var monthCards = monthsOrder
          .map(function (mName) {
            var items = userYearSpps.filter(function (s) {
              return String(s.bulan).toLowerCase() === mName.toLowerCase();
            });
            if (!items.length) {
              return (
                '<div class="stat-box" style="background:var(--color-white);">' +
                '  <div style="display:flex;justify-content:space-between;align-items:center;">' +
                '    <strong>' + mName + ' ' + app.escapeHtml(state.year) + '</strong>' +
                '    <span class="muted" style="font-size:0.82rem;">Belum ada pembayaran</span>' +
                '  </div>' +
                '</div>'
              );
            }
            return items
              .map(function (spp) {
                var actions =
                  spp.status === 'Menunggu'
                    ? '<div style="display:flex;gap:8px;margin-top:8px;">' +
                      '  <button type="button" class="btn btn-primary btn-sm btn-approve-spp" data-id="' + app.escapeHtml(spp.id) + '">ACC / Setujui</button>' +
                      '  <button type="button" class="btn btn-danger btn-sm btn-reject-spp" data-id="' + app.escapeHtml(spp.id) + '">Tolak</button>' +
                      '</div>'
                    : '';
                return (
                  '<div class="stat-box" style="background:var(--color-white);">' +
                  '  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">' +
                  '    <strong>' + mName + ' ' + app.escapeHtml(state.year) + '</strong>' +
                  '    <span class="' + statusBadgeClass(spp.status) + '">' + app.escapeHtml(spp.status) + '</span>' +
                  '  </div>' +
                  '  <p class="muted" style="margin:6px 0 0;font-size:0.86rem;">' +
                  app.escapeHtml(spp.hari) + ', ' + app.escapeHtml(spp.tanggal) + ' · Jam: ' + app.escapeHtml(spp.jamBayar) +
                  '  </p>' +
                  renderProofImg(spp.proofDataUrl) +
                  actions +
                  '</div>'
                );
              })
              .join('');
          })
          .join('');

        contentEl.innerHTML =
          '<div class="card">' +
          '  <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px;">' +
          '    <div>' +
          '      <h2 class="card-title" style="margin:0;">SPP Per Bulan — ' + app.escapeHtml(stu.name) + ' (' + app.escapeHtml(stu.id) + ')</h2>' +
          '      <span class="muted">Program: ' + app.escapeHtml(stu.kelas || '-') + ' · Tahun ' + app.escapeHtml(state.year) + '</span>' +
          '    </div>' +
          '    <button type="button" id="btn-spp-back-users" class="btn btn-outline btn-sm">&larr; Kembali ke Daftar Siswa</button>' +
          '  </div>' +
          '  <div class="grid-cards">' + monthCards + '</div>' +
          '</div>';

        document.getElementById('btn-spp-back-users').addEventListener('click', function () {
          state.selectedUserId = null;
          renderMain();
        });
        bindSppActions(contentEl);
      } else {
        // Rekap Tahunan per Siswa (klik siswa -> detail per bulan)
        var yearOptionsHtml = yearOptions
          .map(function (y) {
            return '<option value="' + app.escapeHtml(y) + '" ' + (y === state.year ? 'selected' : '') + '>Tahun ' + app.escapeHtml(y) + '</option>';
          })
          .join('');

        var filteredStudents = students
          .filter(function (stu) {
            return matchesProgramBatch(stu.kelas, state.programFilter, state.batchFilter);
          })
          .sort(function (a, b) {
            var ka = String(a.kelas || '').localeCompare(String(b.kelas || ''));
            if (ka !== 0) return ka;
            return String(a.name || '').localeCompare(String(b.name || ''));
          });

        var studentRows = filteredStudents
          .map(function (stu) {
            var spps = list.filter(function (s) {
              return String(s.userId) === String(stu.id) && String(s.tahun) === String(state.year);
            });
            var lunasCount = 0;
            var pendingCount = 0;
            monthsOrder.forEach(function (mName) {
              var hasApproved = spps.some(function (s) {
                return String(s.bulan).toLowerCase() === mName.toLowerCase() && s.status === 'Disetujui';
              });
              var hasPending = spps.some(function (s) {
                return String(s.bulan).toLowerCase() === mName.toLowerCase() && s.status === 'Menunggu';
              });
              if (hasApproved) lunasCount++;
              else if (hasPending) pendingCount++;
            });

            return (
              '<tr>' +
              '  <td><code>' + app.escapeHtml(stu.id) + '</code></td>' +
              '  <td><strong>' + app.escapeHtml(stu.name) + '</strong><br /><span class="muted" style="font-size:0.8rem;">' + app.escapeHtml(stu.kelas || '-') + '</span></td>' +
              '  <td><span class="badge badge-hadir">' + lunasCount + ' / 12 Bulan</span></td>' +
              '  <td>' + (pendingCount > 0 ? '<span class="badge badge-terlambat">' + pendingCount + ' Menunggu</span>' : '<span class="muted">0</span>') + '</td>' +
              '  <td><button type="button" class="btn btn-primary btn-sm btn-open-spp-user" data-uid="' + app.escapeHtml(stu.id) + '">Lihat Per Bulan</button></td>' +
              '</tr>'
            );
          })
          .join('');

        contentEl.innerHTML =
          '<div class="card">' +
          '  <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px;">' +
          '    <h2 class="card-title" style="margin:0;">Pembayaran SPP — Rekap Tahunan</h2>' +
          '    <div style="display:flex;gap:8px;flex-wrap:wrap;">' +
          '      <select id="spp-year-select" class="form-control" style="width:auto;">' + yearOptionsHtml + '</select>' +
          '      <button type="button" id="btn-dl-spp-csv" class="btn btn-outline btn-sm">Unduh CSV Tahunan</button>' +
          '    </div>' +
          '  </div>' +
          tabButtons +
          '  <div class="grid-auto" style="margin-bottom:12px;">' +
          '    <div class="form-group" style="margin:0;">' +
          '      <label class="form-label" for="spp-program-filter">Filter Program / Kelas</label>' +
          '      <select id="spp-program-filter" class="form-control">' + buildProgramOptionsHtml(app, pbOpts.programs, state.programFilter) + '</select>' +
          '    </div>' +
          '    <div class="form-group" style="margin:0;">' +
          '      <label class="form-label" for="spp-batch-filter">Filter Batch</label>' +
          '      <select id="spp-batch-filter" class="form-control">' + buildBatchOptionsHtml(app, pbOpts.batches, state.batchFilter) + '</select>' +
          '    </div>' +
          '  </div>' +
          '  <div class="table-wrap">' +
          '    <table class="table">' +
          '      <thead><tr><th>ID</th><th>Siswa</th><th>ACC / Lunas</th><th>Menunggu</th><th>Detail</th></tr></thead>' +
          '      <tbody>' + (studentRows || '<tr><td colspan="5" class="muted">Belum ada data siswa pada filter ini.</td></tr>') + '</tbody>' +
          '    </table>' +
          '  </div>' +
          '</div>';

        document.getElementById('spp-year-select').addEventListener('change', function (e) {
          state.year = e.target.value;
          renderMain();
        });

        document.getElementById('spp-program-filter').addEventListener('change', function (e) {
          state.programFilter = e.target.value;
          renderMain();
        });

        document.getElementById('spp-batch-filter').addEventListener('change', function (e) {
          state.batchFilter = e.target.value;
          renderMain();
        });

        document.getElementById('btn-dl-spp-csv').addEventListener('click', function () {
          var header = ['ID', 'Nama', 'Program'].concat(monthsOrder);
          var lines = [header.join(',')];
          filteredStudents.forEach(function (stu) {
            var spps = list.filter(function (s) {
              return String(s.userId) === String(stu.id) && String(s.tahun) === String(state.year);
            });
            var cols = [
              stu.id,
              '"' + String(stu.name).replace(/"/g, '""') + '"',
              '"' + String(stu.kelas || '').replace(/"/g, '""') + '"'
            ];
            monthsOrder.forEach(function (mName) {
              var match = spps.find(function (s) {
                return String(s.bulan).toLowerCase() === mName.toLowerCase();
              });
              cols.push(match ? match.status + ' (' + match.tanggal + ')' : 'Belum');
            });
            lines.push(cols.join(','));
          });
          var csv = '\uFEFF' + lines.join('\r\n');
          var blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
          var url = URL.createObjectURL(blob);
          var a = document.createElement('a');
          a.href = url;
          a.download = 'rekap-spp-ats-' + state.year + '.csv';
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
          app.showToast('CSV Rekap Tahunan SPP diunduh.', 'success');
        });

        contentEl.querySelectorAll('.btn-open-spp-user').forEach(function (btn) {
          btn.addEventListener('click', function () {
            state.selectedUserId = btn.getAttribute('data-uid');
            renderMain();
          });
        });
      }

      var tabTahunan = document.getElementById('spp-tab-tahunan');
      var tabAntrean = document.getElementById('spp-tab-antrean');
      if (tabTahunan) {
        tabTahunan.addEventListener('click', function () {
          state.tab = 'tahunan';
          state.selectedUserId = null;
          renderMain();
        });
      }
      if (tabAntrean) {
        tabAntrean.addEventListener('click', function () {
          state.tab = 'antrean';
          state.selectedUserId = null;
          renderMain();
        });
      }
    }

    renderMain();
  }

  // A6: Rekap Bulanan (pilih bulan & tahun), per orang, saring Program/Batch/batas, unduh CSV (tanpa persentase)
  async function renderRekap(contentEl, app, data) {
    var defaultMonth = data.currentMonth || data.todayDate.slice(0, 7);
    var pbOpts = collectProgramBatchOptions(data.users, data.programs);

    var studentOptions = data.users
      .filter(function (u) {
        return u.role === 'siswa';
      })
      .map(function (u) {
        return '<option value="' + app.escapeHtml(u.id) + '">' + app.escapeHtml(u.name) + ' (' + app.escapeHtml(u.id) + ')</option>';
      })
      .join('');

    contentEl.innerHTML =
      '<div class="card">' +
      '  <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px;">' +
      '    <h2 class="card-title" style="margin:0;">Rekap Kehadiran Bulanan</h2>' +
      '    <button type="button" id="btn-download-csv" class="btn btn-primary btn-sm">Unduh CSV</button>' +
      '  </div>' +
      '  <div class="grid-auto" style="margin-bottom:14px;">' +
      '    <div class="form-group" style="margin:0;">' +
      '      <label class="form-label" for="recap-month">Bulan &amp; Tahun</label>' +
      '      <input id="recap-month" class="form-control" type="month" value="' + defaultMonth + '" />' +
      '    </div>' +
      '    <div class="form-group" style="margin:0;">' +
      '      <label class="form-label" for="recap-program-filter">Program / Kelas</label>' +
      '      <select id="recap-program-filter" class="form-control">' + buildProgramOptionsHtml(app, pbOpts.programs, 'ALL') + '</select>' +
      '    </div>' +
      '    <div class="form-group" style="margin:0;">' +
      '      <label class="form-label" for="recap-batch-filter">Batch</label>' +
      '      <select id="recap-batch-filter" class="form-control">' + buildBatchOptionsHtml(app, pbOpts.batches, 'ALL') + '</select>' +
      '    </div>' +
      '    <div class="form-group" style="margin:0;">' +
      '      <label class="form-label" for="recap-user">Siswa</label>' +
      '      <select id="recap-user" class="form-control">' +
      '        <option value="ALL">Semua Siswa</option>' +
      studentOptions +
      '      </select>' +
      '    </div>' +
      '    <div class="form-group" style="margin:0;">' +
      '      <label class="form-label" for="recap-limit-filter">Saring Batas Kuota</label>' +
      '      <select id="recap-limit-filter" class="form-control">' +
      '        <option value="ALL">Semua Siswa</option>' +
      '        <option value="LIMIT_ONLY">Mencapai / Melebihi Batas</option>' +
      '      </select>' +
      '    </div>' +
      '  </div>' +
      '  <div class="table-wrap">' +
      '    <table class="table">' +
      '      <thead><tr><th>ID</th><th>Nama</th><th>Program</th><th>Hadir</th><th>Terlambat</th><th>Izin</th><th>Sakit</th><th>Alpa</th><th>Status Batas</th><th>SP</th></tr></thead>' +
      '      <tbody id="recap-tbody"></tbody>' +
      '    </table>' +
      '  </div>' +
      '</div>';

    var currentRecapRows = [];

    async function loadRecap() {
      var monthVal = document.getElementById('recap-month').value || defaultMonth;
      var res = await global.ATS_API.getRecap({
        month: monthVal,
        userId: document.getElementById('recap-user').value,
        limitFilter: document.getElementById('recap-limit-filter').value
      });
      var progVal = document.getElementById('recap-program-filter').value;
      var batchVal = document.getElementById('recap-batch-filter').value;
      currentRecapRows = (res.rows || [])
        .filter(function (r) {
          return matchesProgramBatch(r.kelas, progVal, batchVal);
        })
        .sort(function (a, b) {
          var ka = String(a.kelas || '').localeCompare(String(b.kelas || ''));
          if (ka !== 0) return ka;
          return String(a.name || '').localeCompare(String(b.name || ''));
        });
      var tbody = document.getElementById('recap-tbody');
      tbody.innerHTML = currentRecapRows.length
        ? currentRecapRows
            .map(function (r) {
              var limitBadges = [];
              if (r.alpaState === 'exceeded') limitBadges.push('<span class="badge badge-alpa">Melebihi Alpa</span>');
              else if (r.alpaState === 'warning') limitBadges.push('<span class="badge badge-terlambat">Batas Alpa</span>');
              if (r.izinState === 'exceeded') limitBadges.push('<span class="badge badge-alpa">Melebihi Izin</span>');
              else if (r.izinState === 'warning') limitBadges.push('<span class="badge badge-terlambat">Batas Izin</span>');

              var spHtml =
                r.spStatus === 'red'
                  ? '<span class="badge badge-alpa">' + app.escapeHtml(r.spLabel) + '</span>'
                  : r.spStatus === 'yellow'
                  ? '<span class="badge badge-terlambat">' + app.escapeHtml(r.spLabel) + '</span>'
                  : '<span class="muted">-</span>';

              return (
                '<tr>' +
                '  <td><code>' + app.escapeHtml(r.id) + '</code></td>' +
                '  <td><strong>' + app.escapeHtml(r.name) + '</strong></td>' +
                '  <td>' + app.escapeHtml(r.kelas || '-') + '</td>' +
                '  <td>' + r.Hadir + '</td>' +
                '  <td>' + r.Terlambat + '</td>' +
                '  <td>' + r.Izin + '</td>' +
                '  <td>' + r.Sakit + '</td>' +
                '  <td>' + r.Alpa + '</td>' +
                '  <td>' + (limitBadges.length ? limitBadges.join(' ') : '<span class="badge badge-hadir">Aman</span>') + '</td>' +
                '  <td>' + spHtml + '</td>' +
                '</tr>'
              );
            })
            .join('')
        : '<tr><td colspan="10" class="muted">Tidak ada data yang cocok pada bulan ini.</td></tr>';
    }

    ['recap-month', 'recap-program-filter', 'recap-batch-filter', 'recap-user', 'recap-limit-filter'].forEach(function (id) {
      document.getElementById(id).addEventListener('change', loadRecap);
    });

    document.getElementById('btn-download-csv').addEventListener('click', function () {
      var monthVal = document.getElementById('recap-month').value || defaultMonth;
      var header = ['ID', 'Nama', 'Program', 'Hadir', 'Terlambat', 'Izin', 'Sakit', 'Alpa', 'SP'];
      var lines = [header.join(',')];
      currentRecapRows.forEach(function (r) {
        var row = [
          r.id,
          '"' + String(r.name).replace(/"/g, '""') + '"',
          '"' + String(r.kelas || '').replace(/"/g, '""') + '"',
          r.Hadir,
          r.Terlambat,
          r.Izin,
          r.Sakit,
          r.Alpa,
          '"' + String(r.spLabel || '-').replace(/"/g, '""') + '"'
        ];
        lines.push(row.join(','));
      });
      var csvContent = '\uFEFF' + lines.join('\r\n');
      var blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'rekap-bulanan-ats-' + monthVal + '.csv';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      app.showToast('File CSV bulanan berhasil diunduh.', 'success');
    });

    await loadRecap();
  }

  // A11: Surat Peringatan (SP) - Daftar Perlu SP, Terbitkan SP, Riwayat SP, Tandai Diserahkan
  function openIssueSpModal(app, adminId, studentItem, onIssued) {
    var backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML =
      '<div class="modal-card" role="dialog" aria-modal="true">' +
      '  <h3 class="card-title" style="margin-top:0;">Terbitkan Surat Peringatan (SP)</h3>' +
      '  <p class="muted" style="margin-top:0;">Siswa: <strong>' + app.escapeHtml(studentItem.name) + '</strong> (' + app.escapeHtml(studentItem.id) + ') · Bulan: <strong>' + app.escapeHtml(studentItem.bulan) + '</strong></p>' +
      '  <div id="sp-modal-err" class="alert alert-error" style="display:none;"></div>' +
      '  <form id="sp-issue-form">' +
      '    <div class="form-group">' +
      '      <label class="form-label" for="sp-alasan">Alasan (Terisi Otomatis)</label>' +
      '      <textarea id="sp-alasan" class="form-control" rows="2" required>' + app.escapeHtml(studentItem.autoReason) + '</textarea>' +
      '    </div>' +
      '    <div class="form-group">' +
      '      <label class="form-label" for="sp-catatan">Catatan Admin (Opsional)</label>' +
      '      <textarea id="sp-catatan" class="form-control" rows="3" placeholder="Contoh: Harap menghadap pembimbing akademik bersama orang tua/wali."></textarea>' +
      '    </div>' +
      '    <div style="display:flex;gap:8px;justify-content:flex-end;">' +
      '      <button type="button" id="btn-cancel-sp" class="btn btn-outline">Batal</button>' +
      '      <button type="submit" class="btn btn-danger">Terbitkan SP</button>' +
      '    </div>' +
      '  </form>' +
      '</div>';

    document.body.appendChild(backdrop);

    function closeModal() {
      if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
    }
    document.getElementById('btn-cancel-sp').addEventListener('click', closeModal);
    backdrop.addEventListener('click', function (e) {
      if (e.target === backdrop) closeModal();
    });

    document.getElementById('sp-issue-form').addEventListener('submit', async function (e) {
      e.preventDefault();
      var errEl = document.getElementById('sp-modal-err');
      errEl.style.display = 'none';
      try {
        await global.ATS_API.issueSp({
          adminId: adminId,
          userId: studentItem.id,
          bulan: studentItem.bulan,
          alasan: document.getElementById('sp-alasan').value,
          catatanAdmin: document.getElementById('sp-catatan').value
        });
        closeModal();
        app.showToast('Surat Peringatan (SP) berhasil diterbitkan.', 'success');
        await onIssued();
      } catch (err) {
        errEl.textContent = err.message || 'Gagal menerbitkan SP.';
        errEl.style.display = 'block';
      }
    });
  }

  function renderSp(contentEl, app, session, data, refresh) {
    var needRows = (data.needSpList || [])
      .map(function (st) {
        return (
          '<tr>' +
          '  <td><code>' + app.escapeHtml(st.id) + '</code></td>' +
          '  <td><strong>' + app.escapeHtml(st.name) + '</strong><br /><span class="muted" style="font-size:0.8rem;">' + app.escapeHtml(st.kelas) + '</span></td>' +
          '  <td>' + app.escapeHtml(st.autoReason) + '</td>' +
          '  <td><button type="button" class="btn btn-danger btn-sm btn-issue-sp" data-id="' + app.escapeHtml(st.id) + '">Terbitkan SP</button></td>' +
          '</tr>'
        );
      })
      .join('');

    var historyRows = (data.spList || [])
      .map(function (sp) {
        var delivered = sp.statusPenyerahan === 'Sudah Diserahkan';
        return (
          '<tr>' +
          '  <td><strong>' + app.escapeHtml(sp.nomor) + '</strong><br /><span class="muted" style="font-size:0.8rem;">' + app.escapeHtml(sp.tanggal) + '</span></td>' +
          '  <td><strong>' + app.escapeHtml(sp.userName) + '</strong><br /><span class="muted" style="font-size:0.8rem;">' + app.escapeHtml(sp.userId) + '</span></td>' +
          '  <td>' + app.escapeHtml(sp.alasan) + (sp.catatanAdmin ? '<br /><span class="muted" style="font-size:0.82rem;">Catatan: ' + app.escapeHtml(sp.catatanAdmin) + '</span>' : '') + '</td>' +
          '  <td><span class="badge ' + (delivered ? 'badge-hadir' : 'badge-terlambat') + '">' + app.escapeHtml(sp.statusPenyerahan) + '</span></td>' +
          '  <td>' +
          (!delivered
            ? '<button type="button" class="btn btn-primary btn-sm btn-mark-sp" data-spid="' + app.escapeHtml(sp.id) + '">Tandai Diserahkan</button>'
            : '<span class="muted" style="font-size:0.82rem;">Selesai</span>') +
          '  </td>' +
          '</tr>'
        );
      })
      .join('');

    contentEl.innerHTML =
      '<div class="stack-md">' +
      '  <section class="card">' +
      '    <h2 class="card-title">Daftar &ldquo;Perlu SP&rdquo; (Melebihi Batas Bulan ' + app.escapeHtml(data.currentMonth) + ')</h2>' +
      '    <div class="table-wrap">' +
      '      <table class="table">' +
      '        <thead><tr><th>ID</th><th>Siswa</th><th>Alasan Pelanggaran</th><th>Aksi</th></tr></thead>' +
      '        <tbody>' + (needRows || '<tr><td colspan="4" class="muted">Tidak ada siswa yang perlu diterbitkan SP saat ini.</td></tr>') + '</tbody>' +
      '      </table>' +
      '    </div>' +
      '  </section>' +
      '  <section class="card">' +
      '    <h2 class="card-title">Riwayat Surat Peringatan (SP)</h2>' +
      '    <div class="table-wrap">' +
      '      <table class="table">' +
      '        <thead><tr><th>Nomor / Tgl</th><th>Siswa</th><th>Alasan &amp; Catatan</th><th>Status</th><th>Aksi</th></tr></thead>' +
      '        <tbody>' + (historyRows || '<tr><td colspan="5" class="muted">Belum ada SP yang diterbitkan.</td></tr>') + '</tbody>' +
      '      </table>' +
      '    </div>' +
      '  </section>' +
      '</div>';

    contentEl.querySelectorAll('.btn-issue-sp').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var uid = btn.getAttribute('data-id');
        var item = (data.needSpList || []).find(function (x) {
          return x.id === uid;
        });
        if (item) {
          openIssueSpModal(app, session.user.id, item, refresh);
        }
      });
    });

    contentEl.querySelectorAll('.btn-mark-sp').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        var spId = btn.getAttribute('data-spid');
        var ok = await app.showConfirm({
          title: 'Tandai SP Sudah Diserahkan?',
          message: 'Status Surat Peringatan ini akan diubah menjadi Sudah Diserahkan.',
          confirmText: 'Ya, Tandai Diserahkan'
        });
        if (!ok) return;
        await global.ATS_API.markSpDelivered(spId);
        app.showToast('SP ditandai sudah diserahkan.', 'success');
        await refresh();
      });
    });
  }

  function normalizeTimeValue(val, fallback) {
    var s = String(val || '').trim();
    if (/^\d{2}:\d{2}$/.test(s)) return s;
    var m = s.match(/(\d{1,2}):(\d{2})/);
    if (m && s.indexOf('GMT') !== -1) {
      var d = new Date(s);
      if (!isNaN(d.getTime())) {
        return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
      }
    }
    return fallback;
  }

  // A7 & A10: Pengaturan Lokasi, Radius, Jam, Batas Bulanan, Hari Belajar, Program, Backend GAS, & Reset Demo
  function renderPengaturan(contentEl, app, data, refresh) {
    var s = data.settings;
    var jamMasukVal = normalizeTimeValue(s.jamMasuk, '08:00');
    var batasTerlambatVal = normalizeTimeValue(s.batasTerlambat, '08:15');
    var jamPulangVal = normalizeTimeValue(s.jamPulang, '12:00');
    var currentGasUrl = global.ATS_API.getBackendUrl();
    var allDays = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
    var activeDays = Array.isArray(s.hariBelajar) ? s.hariBelajar : ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat'];

    var daysHtml = allDays
      .map(function (day) {
        var checked = activeDays.indexOf(day) !== -1 ? 'checked' : '';
        return (
          '<label style="display:inline-flex;align-items:center;gap:6px;padding:6px 10px;border:1px solid var(--color-border);border-radius:8px;cursor:pointer;background:var(--color-white);">' +
          '  <input type="checkbox" class="chk-hari-belajar" value="' + day + '" ' + checked + ' /> ' + day +
          '</label>'
        );
      })
      .join('');

    var programsHtml = (data.programs || ['Tokyo Class'])
      .map(function (p) {
        return '<span class="badge badge-izin" style="font-size:0.86rem;padding:6px 12px;">' + app.escapeHtml(p) + '</span>';
      })
      .join(' ');

    contentEl.innerHTML =
      '<div class="stack-md">' +
      '  <section class="card">' +
      '    <h2 class="card-title">Pengaturan Jam &amp; Batas Bulanan</h2>' +
      '    <div id="settings-err" class="alert alert-error" style="display:none;"></div>' +
      '    <form id="settings-form">' +
      '      <div class="grid-auto">' +
      '        <div class="form-group">' +
      '          <label class="form-label" for="set-masuk">Jam Masuk</label>' +
      '          <input id="set-masuk" class="form-control" type="time" value="' + app.escapeHtml(jamMasukVal) + '" required />' +
      '        </div>' +
      '        <div class="form-group">' +
      '          <label class="form-label" for="set-terlambat">Batas Terlambat</label>' +
      '          <input id="set-terlambat" class="form-control" type="time" value="' + app.escapeHtml(batasTerlambatVal) + '" required />' +
      '        </div>' +
      '        <div class="form-group">' +
      '          <label class="form-label" for="set-pulang">Jam Pulang</label>' +
      '          <input id="set-pulang" class="form-control" type="time" value="' + app.escapeHtml(jamPulangVal) + '" required />' +
      '        </div>' +
      '        <div class="form-group">' +
      '          <label class="form-label" for="set-alpa">Batas Alpa / Bulan</label>' +
      '          <input id="set-alpa" class="form-control" type="number" min="1" value="' + (s.batasAlpa != null ? s.batasAlpa : 2) + '" required />' +
      '        </div>' +
      '        <div class="form-group">' +
      '          <label class="form-label" for="set-izin">Batas Izin / Bulan</label>' +
      '          <input id="set-izin" class="form-control" type="number" min="1" value="' + (s.batasIzin != null ? s.batasIzin : 3) + '" required />' +
      '        </div>' +
      '      </div>' +
      '      <div class="form-group">' +
      '        <label class="form-label">Hari Belajar</label>' +
      '        <div style="display:flex;gap:8px;flex-wrap:wrap;">' + daysHtml + '</div>' +
      '      </div>' +
      '      <button type="submit" class="btn btn-primary">Simpan Pengaturan</button>' +
      '    </form>' +
      '  </section>' +
      '  <section class="card">' +
      '    <h2 class="card-title">Daftar Program / Kelas</h2>' +
      '    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;">' + programsHtml + '</div>' +
      '    <form id="program-form" style="display:flex;gap:8px;flex-wrap:wrap;">' +
      '      <input id="new-program-name" class="form-control" style="flex:1 1 200px;" type="text" placeholder="Tambah program baru (misal: Tokyo Class / Batch 1 atau Osaka Class)" required />' +
      '      <button type="submit" class="btn btn-outline">Tambah Program</button>' +
      '    </form>' +
      '  </section>' +
      '  <section class="card">' +
      '    <h2 class="card-title">Koneksi Backend Online (Google Apps Script)</h2>' +
      '    <p class="muted" style="margin-top:0;">Tempel URL Web App Google Apps Script (berakhiran <code>/exec</code>) agar seluruh perangkat tersinkronisasi ke Google Sheets. Kosongkan untuk memakai penyimpanan lokal browser.</p>' +
      '    <div class="form-group">' +
      '      <label class="form-label" for="set-gas-url">URL Web App Google Apps Script</label>' +
      '      <input id="set-gas-url" class="form-control" type="url" value="' + app.escapeHtml(currentGasUrl) + '" placeholder="https://script.google.com/macros/s/.../exec" />' +
      '    </div>' +
      '    <div style="display:flex;gap:8px;flex-wrap:wrap;">' +
      '      <button type="button" id="btn-test-gas" class="btn btn-outline btn-sm">Uji Koneksi</button>' +
      '      <button type="button" id="btn-save-gas" class="btn btn-primary btn-sm">Simpan URL Backend</button>' +
      '    </div>' +
      '  </section>' +
      '  <section class="card">' +
      '    <h2 class="card-title">Reset Data Absensi &amp; Transaksi</h2>' +
      '    <p class="muted" style="margin-top:0;">Pilih tanggal tertentu untuk mereset sesi, absensi, dan izin pada hari tersebut saja, atau reset semua data transaksi. Akun pengguna dan kata sandi tetap dipertahankan.</p>' +
      '    <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:14px;">' +
      '      <input id="reset-target-date" class="form-control" style="max-width:200px;" type="date" value="' + app.escapeHtml(data.todayDate) + '" />' +
      '      <button type="button" id="btn-reset-by-date" class="btn btn-outline">Reset Data Tanggal Ini</button>' +
      '    </div>' +
      '    <div style="padding-top:12px;border-top:1px solid var(--color-border);">' +
      '      <button type="button" id="btn-reset-demo-settings" class="btn btn-danger">Reset Semua Data (Pertahankan Akun)</button>' +
      '    </div>' +
      '  </section>' +
      '</div>';

    document.getElementById('settings-form').addEventListener('submit', async function (e) {
      e.preventDefault();
      var errEl = document.getElementById('settings-err');
      errEl.style.display = 'none';
      var selectedDays = [];
      contentEl.querySelectorAll('.chk-hari-belajar:checked').forEach(function (chk) {
        selectedDays.push(chk.value);
      });
      try {
        await global.ATS_API.updateSettings({
          schoolLat: s.schoolLat,
          schoolLng: s.schoolLng,
          radiusMeter: s.radiusMeter,
          jamMasuk: document.getElementById('set-masuk').value,
          batasTerlambat: document.getElementById('set-terlambat').value,
          jamPulang: document.getElementById('set-pulang').value,
          batasAlpa: document.getElementById('set-alpa').value,
          batasIzin: document.getElementById('set-izin').value,
          hariBelajar: selectedDays
        });
        await app.showResultModal({
          type: 'success',
          title: 'Pengaturan Tersimpan',
          message: 'Jam absensi, hari belajar, dan batas bulanan berhasil disimpan.'
        });
        await refresh();
      } catch (err) {
        var errMsg = err.message || 'Gagal menyimpan pengaturan.';
        errEl.textContent = errMsg;
        errEl.style.display = 'block';
        await app.showResultModal({
          type: 'error',
          title: 'Gagal Menyimpan Pengaturan',
          message: errMsg
        });
      }
    });

    document.getElementById('program-form').addEventListener('submit', async function (e) {
      e.preventDefault();
      var nameInput = document.getElementById('new-program-name');
      try {
        await global.ATS_API.addProgram(nameInput.value);
        await app.showResultModal({
          type: 'success',
          title: 'Program Ditambahkan',
          message: 'Program baru berhasil disimpan.'
        });
        await refresh();
      } catch (err) {
        await app.showResultModal({
          type: 'error',
          title: 'Gagal Menambah Program',
          message: err.message || 'Gagal menambah program.'
        });
      }
    });

    document.getElementById('btn-test-gas').addEventListener('click', async function () {
      var url = document.getElementById('set-gas-url').value;
      try {
        await global.ATS_API.testBackendConnection(url);
        await app.showResultModal({
          type: 'success',
          title: 'Koneksi Berhasil',
          message: 'Aplikasi berhasil terhubung ke Google Apps Script.'
        });
      } catch (err) {
        await app.showResultModal({
          type: 'error',
          title: 'Koneksi Gagal',
          message: err.message || 'Tidak dapat terhubung ke URL tersebut.'
        });
      }
    });

    document.getElementById('btn-save-gas').addEventListener('click', async function () {
      var url = document.getElementById('set-gas-url').value;
      await global.ATS_API.setBackendUrl(url);
      await app.showResultModal({
        type: 'success',
        title: 'URL Backend Tersimpan',
        message: url.trim() ? 'Aplikasi kini terhubung online ke Google Apps Script.' : 'URL Backend dikosongkan (mode lokal).'
      });
      await refresh();
    });

    document.getElementById('btn-reset-by-date').addEventListener('click', function () {
      var dateVal = document.getElementById('reset-target-date').value;
      if (!dateVal) {
        app.showResultModal({
          type: 'error',
          title: 'Tanggal Belum Dipilih',
          message: 'Pilih tanggal terlebih dahulu sebelum mereset data.'
        });
        return;
      }
      app.handleResetDemo(dateVal);
    });

    document.getElementById('btn-reset-demo-settings').addEventListener('click', function () {
      app.handleResetDemo('');
    });
  }

  async function render(container, app, session, subRoute) {
    var currentTab = subRoute || 'ringkasan';

    var menuItems = [
      { key: 'ringkasan', label: 'Ringkasan Hari Ini', route: '#/admin' },
      { key: 'pengguna', label: 'Kelola Pengguna', route: '#/admin/pengguna' },
      { key: 'absensi', label: 'Data Absensi & Koreksi', route: '#/admin/absensi' },
      { key: 'izin', label: 'Persetujuan Izin', route: '#/admin/izin' },
      { key: 'spp', label: 'Pembayaran SPP', route: '#/admin/spp' },
      { key: 'sp', label: 'Surat Peringatan (SP)', route: '#/admin/sp' },
      { key: 'rekap', label: 'Rekap Bulanan & CSV', route: '#/admin/rekap' },
      { key: 'pengaturan', label: 'Pengaturan Sekolah', route: '#/admin/pengaturan' }
    ];

    var activeItem =
      menuItems.find(function (m) {
        return m.key === currentTab;
      }) || menuItems[0];

    var navHtml = menuItems
      .map(function (item) {
        return (
          '<button type="button" class="admin-nav-item ' +
          (item.key === activeItem.key ? 'active' : '') +
          '" data-route="' +
          item.route +
          '">' +
          item.label +
          '</button>'
        );
      })
      .join('');

    var hamburgerSvg =
      '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">' +
      '<line x1="3" y1="6" x2="21" y2="6"/>' +
      '<line x1="3" y1="12" x2="21" y2="12"/>' +
      '<line x1="3" y1="18" x2="21" y2="18"/>' +
      '</svg>';

    container.innerHTML =
      '<div class="admin-layout">' +
      '  <div class="mobile-menu-toggle" style="width:100%;padding:10px 16px;background:var(--color-white);border-bottom:1px solid var(--color-border);justify-content:space-between;">' +
      '    <button type="button" id="btn-toggle-admin-menu" class="btn btn-outline btn-sm" style="gap:8px;">' +
      hamburgerSvg +
      '      <span>' + app.escapeHtml(activeItem.label) + '</span>' +
      '    </button>' +
      '  </div>' +
      '  <aside class="admin-sidebar" id="admin-sidebar" aria-label="Menu Admin">' +
      navHtml +
      '    <div style="margin-top:auto;padding-top:12px;border-top:1px solid var(--color-border);">' +
      '      <button type="button" id="btn-admin-logout" class="btn btn-danger btn-sm btn-block">Keluar dari Akun</button>' +
      '    </div>' +
      '  </aside>' +
      '  <main class="admin-content">' +
      '    <div id="admin-content-body"><div class="card">Memuat data admin...</div></div>' +
      '  </main>' +
      '</div>';

    var sidebar = document.getElementById('admin-sidebar');
    var toggleBtn = document.getElementById('btn-toggle-admin-menu');
    if (toggleBtn && sidebar) {
      toggleBtn.addEventListener('click', function () {
        sidebar.classList.toggle('open');
      });
    }

    var adminLogoutBtn = document.getElementById('btn-admin-logout');
    if (adminLogoutBtn) {
      adminLogoutBtn.addEventListener('click', function () {
        app.handleLogout();
      });
    }

    container.querySelectorAll('.admin-nav-item').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (sidebar) sidebar.classList.remove('open');
        global.location.hash = btn.getAttribute('data-route');
      });
    });

    async function loadAndRender() {
      var data = await global.ATS_API.getAdminDashboardData();
      var bodyEl = document.getElementById('admin-content-body');
      if (!bodyEl) return;

      if (activeItem.key === 'ringkasan') {
        renderRingkasan(bodyEl, app, data);
      } else if (activeItem.key === 'pengguna') {
        renderPengguna(bodyEl, app, session, data, loadAndRender);
      } else if (activeItem.key === 'absensi') {
        renderAbsensi(bodyEl, app, session, data, loadAndRender);
      } else if (activeItem.key === 'izin') {
        renderIzin(bodyEl, app, session, data, loadAndRender);
      } else if (activeItem.key === 'spp') {
        renderSppAdmin(bodyEl, app, session, data, loadAndRender);
      } else if (activeItem.key === 'sp') {
        renderSp(bodyEl, app, session, data, loadAndRender);
      } else if (activeItem.key === 'rekap') {
        await renderRekap(bodyEl, app, data);
      } else if (activeItem.key === 'pengaturan') {
        renderPengaturan(bodyEl, app, data, loadAndRender);
      }
    }

    await loadAndRender();
  }

  global.ATS_PAGES = global.ATS_PAGES || {};
  global.ATS_PAGES.admin = { render: render };
})(window);
