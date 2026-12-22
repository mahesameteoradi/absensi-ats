/**
 * Router utama (hash routing), penjaga peran, dan kerangka UI global.
 */
(function (global) {
  'use strict';

  var currentSession = null;

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(message, type) {
    var container = document.getElementById('toast-container');
    if (!container) return;
    var el = document.createElement('div');
    el.className = 'toast' + (type ? ' toast-' + type : '');
    el.textContent = message;
    container.appendChild(el);
    setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 3200);
  }

  function parseHash() {
    var raw = (global.location.hash || '#/login').replace(/^#\/?/, '');
    var parts = raw.split('/').filter(Boolean);
    return {
      section: parts[0] || 'login',
      subRoute: parts[1] || ''
    };
  }

  function navigateToDefaultRole() {
    if (!currentSession) {
      global.location.hash = '#/login';
      return;
    }
    var role = currentSession.user.role;
    if (role === 'admin') {
      global.location.hash = '#/admin';
    } else if (role === 'guru') {
      global.location.hash = '#/guru';
    } else {
      global.location.hash = '#/siswa';
    }
  }

  async function handleLogout() {
    if (currentSession && !currentSession.user.mustChangePin) {
      var ok = await showConfirm({
        title: 'Keluar dari Akun?',
        message: 'Anda akan keluar dari sesi saat ini dan kembali ke halaman masuk.',
        confirmText: 'Ya, Keluar',
        danger: true
      });
      if (!ok) return;
    }
    await global.ATS_API.logout();
    currentSession = null;
    showToast('Anda telah keluar.');
    global.location.hash = '#/login';
  }

  async function handleResetDemo(targetDate) {
    if (!currentSession || currentSession.user.role !== 'admin') {
      showToast('Hanya Admin yang dapat mereset data.', 'error');
      return;
    }
    var d = String(targetDate || '').trim();
    var ok = await showConfirm({
      title: d ? 'Reset Data Tanggal ' + d + '?' : 'Reset Semua Data Transaksi?',
      message: d
        ? 'Sesi, absensi, pengajuan izin, dan koreksi pada tanggal ' + d + ' akan dihapus. Tanggal lain, akun pengguna, dan kata sandi tetap aman.'
        : 'Seluruh riwayat sesi, absensi, izin, koreksi, SP, dan bukti SPP akan dihapus. Akun pengguna, kata sandi/PIN, dan pengaturan sekolah tetap dipertahankan.',
      confirmText: d ? 'Ya, Reset Tanggal Ini' : 'Ya, Reset Semua',
      danger: true
    });
    if (!ok) return;
    try {
      await global.ATS_API.resetDemoData(d);
      await showResultModal({
        type: 'success',
        title: 'Data Berhasil Direset',
        message: d
          ? 'Data absensi, sesi, dan izin pada tanggal ' + d + ' berhasil dibersihkan.'
          : 'Seluruh data absensi, sesi, izin, SP, dan SPP telah dibersihkan. Akun dan kata sandi tetap aman.'
      });
      renderRoute();
    } catch (err) {
      await showResultModal({
        type: 'error',
        title: 'Gagal Reset Data',
        message: err.message || 'Gagal mereset data.'
      });
    }
  }

  function renderLogoHtml(wrapClass) {
    var onErr =
      "var f=['logo.jpeg','logo.png'];var i=Number(this.dataset.try||0);if(i<f.length){this.dataset.try=i+1;this.src=f[i];}else{this.style.display='none';this.nextElementSibling.style.display='inline';}";
    return (
      '<div class="' +
      wrapClass +
      '">' +
      '<img src="logo.jpg" alt="Logo ATS" class="brand-logo-img" onerror="' +
      onErr +
      '" />' +
      '<span class="brand-logo-fallback" style="display:none;">ATS</span>' +
      '</div>'
    );
  }

  function renderHeader(session, activeSection) {
    var user = session.user;

    return (
      '<header class="top-header">' +
      '  <div class="top-header-inner">' +
      '    <div class="brand">' +
      renderLogoHtml('brand-logo-wrap') +
      '      <div class="brand-text">' +
      '        <span class="brand-title">Akatsuki Tourism School</span>' +
      '        <span class="brand-subtitle">' +
      escapeHtml(user.name) +
      ' · ' +
      escapeHtml(activeSection.toUpperCase()) +
      '</span>' +
      '      </div>' +
      '    </div>' +
      '  </div>' +
      '</header>'
    );
  }

  function renderPublicHeader() {
    return (
      '<header class="top-header">' +
      '  <div class="top-header-inner">' +
      '    <div class="brand">' +
      renderLogoHtml('brand-logo-wrap') +
      '      <div class="brand-text">' +
      '        <span class="brand-title">Akatsuki Tourism School</span>' +
      '        <span class="brand-subtitle">Sistem Absensi</span>' +
      '      </div>' +
      '    </div>' +
      '  </div>' +
      '</header>'
    );
  }

  function bindHeaderEvents() {
    var logoutBtn = document.getElementById('btn-logout');
    if (logoutBtn) logoutBtn.addEventListener('click', handleLogout);

    var resetBtn = document.getElementById('btn-reset-demo');
    if (resetBtn) resetBtn.addEventListener('click', handleResetDemo);

    var switchBtn = document.getElementById('btn-switch-role');
    if (switchBtn) {
      switchBtn.addEventListener('click', function () {
        handleSwitchRole(switchBtn.getAttribute('data-target'));
      });
    }
  }

  async function renderRoute() {
    var appEl = document.getElementById('app');
    if (!appEl) return;

    currentSession = await global.ATS_API.getCurrentSession();
    var route = parseHash();

    // Belum login -> wajib ke login
    if (!currentSession) {
      if (route.section !== 'login') {
        global.location.hash = '#/login';
        return;
      }
      appEl.innerHTML = renderPublicHeader() + '<div id="page-root"></div>';
      global.ATS_PAGES.login.renderLogin(document.getElementById('page-root'), appController);
      return;
    }

    // Wajib ganti PIN -> kunci di halaman ganti-pin
    if (currentSession.user.mustChangePin) {
      if (route.section !== 'ganti-pin') {
        global.location.hash = '#/ganti-pin';
        return;
      }
      appEl.innerHTML = renderPublicHeader() + '<div id="page-root"></div>';
      global.ATS_PAGES.login.renderForceChangePin(
        document.getElementById('page-root'),
        appController,
        currentSession.user
      );
      return;
    }

    // Sudah login & tidak wajib ganti PIN, tapi buka login/ganti-pin -> arahkan ke dashboard peran
    if (route.section === 'login' || route.section === 'ganti-pin') {
      navigateToDefaultRole();
      return;
    }

    var user = currentSession.user;

    // Pengecekan peran
    if (route.section === 'siswa' && user.role !== 'siswa') {
      showToast('Akses ditolak: halaman khusus Siswa.', 'error');
      navigateToDefaultRole();
      return;
    }

    if (route.section === 'guru' && user.role !== 'guru') {
      showToast('Akses ditolak: halaman khusus Guru.', 'error');
      navigateToDefaultRole();
      return;
    }

    if (route.section === 'admin' && user.role !== 'admin') {
      showToast('Akses ditolak: halaman khusus Admin.', 'error');
      navigateToDefaultRole();
      return;
    }

    if (route.section !== 'siswa' && route.section !== 'guru' && route.section !== 'admin') {
      navigateToDefaultRole();
      return;
    }

    appEl.innerHTML = renderHeader(currentSession, route.section) + '<div id="page-root" style="display:flex;flex:1;flex-direction:column;"></div>';
    bindHeaderEvents();

    var pageRoot = document.getElementById('page-root');
    if (route.section === 'siswa') {
      global.ATS_PAGES.siswa.render(pageRoot, appController, currentSession, route.subRoute);
    } else if (route.section === 'guru') {
      global.ATS_PAGES.guru.render(pageRoot, appController, currentSession, route.subRoute);
    } else if (route.section === 'admin') {
      global.ATS_PAGES.admin.render(pageRoot, appController, currentSession, route.subRoute);
    }
  }

  var EYE_OPEN_SVG =
    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>' +
    '<circle cx="12" cy="12" r="3"/>' +
    '</svg>';

  var EYE_CLOSED_SVG =
    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/>' +
    '<path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/>' +
    '<line x1="1" y1="1" x2="23" y2="23"/>' +
    '</svg>';

  function renderPinInput(id, placeholder, extraAttrs) {
    return (
      '<div class="pin-input-wrap">' +
      '  <input id="' +
      escapeHtml(id) +
      '" class="form-control" type="password" inputmode="numeric" maxlength="6" placeholder="' +
      escapeHtml(placeholder || '') +
      '" ' +
      (extraAttrs || '') +
      ' required />' +
      '  <button type="button" class="pin-toggle-btn" data-pin-target="' +
      escapeHtml(id) +
      '" aria-label="Tampilkan PIN">' +
      EYE_OPEN_SVG +
      '  </button>' +
      '</div>'
    );
  }

  function bindPinToggles(rootEl) {
    if (!rootEl) return;
    rootEl.querySelectorAll('.pin-toggle-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var targetId = btn.getAttribute('data-pin-target');
        var input = document.getElementById(targetId);
        if (!input) return;
        var isHidden = input.type === 'password';
        input.type = isHidden ? 'text' : 'password';
        btn.innerHTML = isHidden ? EYE_CLOSED_SVG : EYE_OPEN_SVG;
        btn.setAttribute('aria-label', isHidden ? 'Sembunyikan PIN' : 'Tampilkan PIN');
      });
    });
  }

  function showConfirm(opts) {
    var options = opts || {};
    var title = options.title || 'Konfirmasi';
    var message = options.message || 'Apakah Anda yakin?';
    var confirmText = options.confirmText || 'Ya, Lanjutkan';
    var cancelText = options.cancelText || 'Batal';
    var btnClass = options.danger ? 'btn btn-danger' : 'btn btn-primary';

    return new Promise(function (resolve) {
      var backdrop = document.createElement('div');
      backdrop.className = 'modal-backdrop';
      backdrop.innerHTML =
        '<div class="modal-card" style="max-width:400px;" role="dialog" aria-modal="true" aria-labelledby="confirm-modal-title">' +
        '  <h3 id="confirm-modal-title" class="card-title" style="margin-top:0;">' +
        escapeHtml(title) +
        '</h3>' +
        '  <p class="muted" style="margin:0 0 18px;">' +
        escapeHtml(message) +
        '</p>' +
        '  <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;">' +
        '    <button type="button" id="confirm-btn-cancel" class="btn btn-outline">' +
        escapeHtml(cancelText) +
        '</button>' +
        '    <button type="button" id="confirm-btn-ok" class="' +
        btnClass +
        '">' +
        escapeHtml(confirmText) +
        '</button>' +
        '  </div>' +
        '</div>';

      document.body.appendChild(backdrop);

      function cleanup(result) {
        document.removeEventListener('keydown', onKeyDown);
        if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
        resolve(result);
      }

      function onKeyDown(e) {
        if (e.key === 'Escape') cleanup(false);
      }

      document.addEventListener('keydown', onKeyDown);
      backdrop.addEventListener('click', function (e) {
        if (e.target === backdrop) cleanup(false);
      });
      document.getElementById('confirm-btn-cancel').addEventListener('click', function () {
        cleanup(false);
      });
      document.getElementById('confirm-btn-ok').addEventListener('click', function () {
        cleanup(true);
      });
    });
  }

  function showResultModal(opts) {
    var options = opts || {};
    var isError = options.type === 'error';
    var title = options.title || (isError ? 'Gagal' : 'Berhasil');
    var message = options.message || '';
    var btnText = options.buttonText || 'OK';

    var iconHtml = isError
      ? '<div style="width:48px;height:48px;margin:0 auto 12px;border-radius:50%;background:var(--color-danger-bg);color:var(--color-danger);display:flex;align-items:center;justify-content:center;font-size:1.4rem;font-weight:800;">!</div>'
      : '<div style="width:48px;height:48px;margin:0 auto 12px;border-radius:50%;background:var(--color-success-bg);color:var(--color-success);display:flex;align-items:center;justify-content:center;font-size:1.4rem;font-weight:800;">&#10003;</div>';

    return new Promise(function (resolve) {
      var backdrop = document.createElement('div');
      backdrop.className = 'modal-backdrop';
      backdrop.innerHTML =
        '<div class="modal-card" style="max-width:380px;text-align:center;" role="dialog" aria-modal="true">' +
        iconHtml +
        '  <h3 class="card-title" style="margin:0 0 8px;">' +
        escapeHtml(title) +
        '</h3>' +
        '  <p class="muted" style="margin:0 0 18px;">' +
        escapeHtml(message) +
        '</p>' +
        '  <button type="button" id="result-modal-ok" class="btn ' +
        (isError ? 'btn-danger' : 'btn-primary') +
        ' btn-block">' +
        escapeHtml(btnText) +
        '</button>' +
        '</div>';

      document.body.appendChild(backdrop);

      function cleanup() {
        document.removeEventListener('keydown', onKeyDown);
        if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
        resolve();
      }

      function onKeyDown(e) {
        if (e.key === 'Escape' || e.key === 'Enter') cleanup();
      }

      document.addEventListener('keydown', onKeyDown);
      backdrop.addEventListener('click', function (e) {
        if (e.target === backdrop) cleanup();
      });
      document.getElementById('result-modal-ok').addEventListener('click', cleanup);
    });
  }

  function getBrowserLocation() {
    return new Promise(function (resolve, reject) {
      if (!global.navigator || !global.navigator.geolocation) {
        reject(new Error('Browser Anda tidak mendukung GPS / Geolocation.'));
        return;
      }

      function onErrorFinal(err) {
        var msg = 'Gagal mengambil lokasi.';
        if (err && err.code === 1) {
          msg = 'Izin lokasi ditolak. Aktifkan izin lokasi di browser.';
        } else if (err && err.code === 2) {
          msg = 'Lokasi tidak tersedia. Pastikan Location/GPS perangkat aktif.';
        } else if (err && err.code === 3) {
          msg = 'Permintaan lokasi habis waktu. Pastikan Location Windows/HP aktif atau isi koordinat manual.';
        }
        reject(new Error(msg));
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
          if (err && err.code === 1) {
            onErrorFinal(err);
            return;
          }
          // Fallback akurasi jaringan/Wi-Fi jika GPS presisi tinggi timeout (sering terjadi di laptop)
          global.navigator.geolocation.getCurrentPosition(
            function (pos2) {
              resolve({
                lat: pos2.coords.latitude,
                lng: pos2.coords.longitude,
                accuracy: Math.round(pos2.coords.accuracy || 0)
              });
            },
            onErrorFinal,
            { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
          );
        },
        { enableHighAccuracy: true, timeout: 4000, maximumAge: 60000 }
      );
    });
  }

  var appController = {
    escapeHtml: escapeHtml,
    showToast: showToast,
    showConfirm: showConfirm,
    showResultModal: showResultModal,
    getBrowserLocation: getBrowserLocation,
    renderLogoHtml: renderLogoHtml,
    renderPinInput: renderPinInput,
    bindPinToggles: bindPinToggles,
    navigateToDefaultRole: navigateToDefaultRole,
    handleLogout: handleLogout,
    handleResetDemo: handleResetDemo,
    onSessionUpdated: async function (session) {
      currentSession = session;
    }
  };

  async function bootstrap() {
    await global.ATS_API.init();
    global.addEventListener('hashchange', renderRoute);
    await renderRoute();
  }

  document.addEventListener('DOMContentLoaded', bootstrap);
})(window);
