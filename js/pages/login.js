/**
 * Halaman Login & Wajib Ganti PIN Pertama (L1, L2, L3, L4)
 */
(function (global) {
  'use strict';

  function renderLogoHtml(wrapClass) {
    return (
      '<div class="' +
      wrapClass +
      '">' +
      '<img src="logo.png" alt="Logo ATS" class="brand-logo-img" ' +
      'onerror="this.style.display=\'none\';this.nextElementSibling.style.display=\'inline\';" />' +
      '<span class="brand-logo-fallback" style="display:none;">ATS</span>' +
      '</div>'
    );
  }

  function renderLogin(container, app) {
    container.innerHTML =
      '<main class="auth-container">' +
      '  <section class="auth-card">' +
      '    <div class="auth-brand">' +
      renderLogoHtml('auth-logo-wrap') +
      '      <h1 class="auth-title">Akatsuki Tourism School</h1>' +
      '      <p class="muted" style="margin:0;">Sistem Absensi Siswa &amp; Guru</p>' +
      '    </div>' +
      '    <div id="login-error" class="alert alert-error" style="display:none;" role="alert"></div>' +
      '    <form id="login-form" novalidate>' +
      '      <div class="form-group">' +
      '        <label class="form-label" for="login-id">ID Pengguna</label>' +
      '        <input id="login-id" class="form-control" type="text" placeholder="Contoh: 2026001 atau G001" autocomplete="username" required />' +
      '      </div>' +
      '      <div class="form-group">' +
      '        <label class="form-label" for="login-pin">PIN (6 angka)</label>' +
      '        <input id="login-pin" class="form-control" type="password" inputmode="numeric" maxlength="6" placeholder="Masukkan 6 angka PIN" autocomplete="current-password" required />' +
      '      </div>' +
      '      <button type="submit" id="login-submit" class="btn btn-primary btn-block">Masuk</button>' +
      '    </form>' +
      '    <div class="demo-accounts-box">' +
      '      <strong>Akun Demo:</strong>' +
      '      <ul>' +
      '        <li>Siswa: <code>2026001</code> s.d. <code>2026005</code> (PIN awal: <code>123456</code>)</li>' +
      '        <li>Guru: <code>G001</code> (PIN: <code>654321</code>)</li>' +
      '        <li>Admin: <code>A001</code> (PIN: <code>654321</code>)</li>' +
      '      </ul>' +
      '    </div>' +
      '    <div class="demo-footer-actions">' +
      '      <button type="button" id="btn-reset-demo-login" class="btn btn-outline btn-sm">Reset data demo</button>' +
      '    </div>' +
      '  </section>' +
      '</main>';

    var form = document.getElementById('login-form');
    var errorBox = document.getElementById('login-error');
    var submitBtn = document.getElementById('login-submit');
    var resetBtn = document.getElementById('btn-reset-demo-login');

    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      errorBox.style.display = 'none';
      var idVal = document.getElementById('login-id').value;
      var pinVal = document.getElementById('login-pin').value;

      submitBtn.disabled = true;
      submitBtn.textContent = 'Memeriksa...';
      try {
        var session = await global.ATS_API.login(idVal, pinVal);
        await app.onSessionUpdated(session);
        if (session.user.mustChangePin) {
          global.location.hash = '#/ganti-pin';
        } else {
          app.navigateToDefaultRole();
        }
      } catch (err) {
        errorBox.textContent = err.message || 'Gagal masuk.';
        errorBox.style.display = 'block';
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Masuk';
      }
    });

    resetBtn.addEventListener('click', function () {
      app.handleResetDemo();
    });
  }

  function renderForceChangePin(container, app, user) {
    container.innerHTML =
      '<main class="auth-container">' +
      '  <section class="auth-card">' +
      '    <div class="auth-brand">' +
      renderLogoHtml('auth-logo-wrap') +
      '      <h1 class="auth-title">Wajib Ganti PIN</h1>' +
      '      <p class="muted" style="margin:0;">Halo, <strong>' +
      app.escapeHtml(user.name) +
      '</strong> (' +
      app.escapeHtml(user.id) +
      ')</p>' +
      '    </div>' +
      '    <div class="alert alert-info">' +
      '      Login pertama wajib mengganti PIN awal dengan PIN baru (6 angka, berbeda dari PIN awal).' +
      '    </div>' +
      '    <div id="pin-error" class="alert alert-error" style="display:none;" role="alert"></div>' +
      '    <form id="force-pin-form" novalidate>' +
      '      <div class="form-group">' +
      '        <label class="form-label" for="old-pin">PIN Lama</label>' +
      '        <input id="old-pin" class="form-control" type="password" inputmode="numeric" maxlength="6" placeholder="Masukkan PIN saat ini" required />' +
      '      </div>' +
      '      <div class="form-group">' +
      '        <label class="form-label" for="new-pin">PIN Baru (6 angka)</label>' +
      '        <input id="new-pin" class="form-control" type="password" inputmode="numeric" maxlength="6" placeholder="Minimal 6 angka berbeda" required />' +
      '      </div>' +
      '      <div class="form-group">' +
      '        <label class="form-label" for="confirm-pin">Ulangi PIN Baru</label>' +
      '        <input id="confirm-pin" class="form-control" type="password" inputmode="numeric" maxlength="6" placeholder="Ketik ulang PIN baru" required />' +
      '      </div>' +
      '      <button type="submit" id="pin-submit" class="btn btn-primary btn-block">Simpan PIN Baru &amp; Lanjut</button>' +
      '    </form>' +
      '    <div class="demo-footer-actions">' +
      '      <button type="button" id="btn-logout-force" class="btn btn-outline btn-sm">Keluar</button>' +
      '    </div>' +
      '  </section>' +
      '</main>';

    var form = document.getElementById('force-pin-form');
    var errorBox = document.getElementById('pin-error');
    var submitBtn = document.getElementById('pin-submit');

    document.getElementById('btn-logout-force').addEventListener('click', function () {
      app.handleLogout();
    });

    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      errorBox.style.display = 'none';

      var oldPin = document.getElementById('old-pin').value.trim();
      var newPin = document.getElementById('new-pin').value.trim();
      var confirmPin = document.getElementById('confirm-pin').value.trim();

      if (newPin !== confirmPin) {
        errorBox.textContent = 'Konfirmasi PIN baru tidak cocok.';
        errorBox.style.display = 'block';
        return;
      }

      submitBtn.disabled = true;
      submitBtn.textContent = 'Menyimpan...';
      try {
        await global.ATS_API.changePin(user.id, oldPin, newPin);
        var updatedSession = await global.ATS_API.getCurrentSession();
        await app.onSessionUpdated(updatedSession);
        app.showToast('PIN berhasil diperbarui.', 'success');
        app.navigateToDefaultRole();
      } catch (err) {
        errorBox.textContent = err.message || 'Gagal mengganti PIN.';
        errorBox.style.display = 'block';
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Simpan PIN Baru & Lanjut';
      }
    });
  }

  global.ATS_PAGES = global.ATS_PAGES || {};
  global.ATS_PAGES.login = {
    renderLogin: renderLogin,
    renderForceChangePin: renderForceChangePin
  };
})(window);
