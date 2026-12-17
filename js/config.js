/**
 * Konfigurasi Backend Sistem Absensi Akatsuki Tourism School (ATS).
 *
 * Isi GAS_WEBAPP_URL dengan URL Web App hasil deploy Google Apps Script
 * (berakhiran /exec) untuk mengaktifkan penyimpanan online di Google Sheets.
 * Jika dibiarkan kosong (''), aplikasi berjalan dengan penyimpanan lokal (localStorage).
 */
(function (global) {
  'use strict';

  global.ATS_CONFIG = {
    GAS_WEBAPP_URL: ''
  };
})(window);
