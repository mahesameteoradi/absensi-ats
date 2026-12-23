/**
 * Backend Google Apps Script + Google Sheets untuk Sistem Absensi ATS.
 *
 * Cara pasang:
 * 1. Buat Google Spreadsheet baru di Google Drive.
 * 2. Buka menu Extensions (Ekstensi) -> Apps Script.
 * 3. Hapus isi Code.gs bawaan, lalu salin seluruh isi file ini ke Code.gs dan simpan.
 * 4. Klik Deploy -> New deployment -> Type: Web app.
 *    - Execute as: Me (Saya)
 *    - Who has access: Anyone (Siapa saja)
 * 5. Salin Web App URL (berakhiran /exec) dan masukkan ke js/config.js (GAS_WEBAPP_URL).
 */

var SHEET_NAMES = {
  USERS: 'Users',
  SESSIONS: 'Sessions',
  ATTENDANCE: 'Attendance',
  LEAVES: 'LeaveRequests',
  CORRECTIONS: 'CorrectionLogs',
  SETTINGS: 'Settings',
  SP: 'SP',
  SPP: 'SppPayments'
};

var HEADERS = {
  Users: ['id', 'name', 'role', 'canAdmin', 'pin', 'initialPin', 'mustChangePin', 'active', 'boundDeviceId', 'kelas'],
  Sessions: ['id', 'date', 'openedBy', 'openedAt', 'closedAt', 'status', 'closedBy'],
  Attendance: ['id', 'sessionId', 'date', 'userId', 'status', 'checkInTime', 'checkOutTime', 'distanceMeter', 'note'],
  LeaveRequests: ['id', 'userId', 'date', 'type', 'reason', 'proofName', 'proofDataUrl', 'status', 'createdAt', 'reviewedBy', 'reviewedAt'],
  CorrectionLogs: ['id', 'changedBy', 'changedAt', 'studentId', 'date', 'oldValue', 'newValue', 'reason'],
  Settings: ['key', 'value'],
  SP: ['id', 'nomor', 'tanggal', 'userId', 'bulan', 'alasan', 'catatanAdmin', 'diterbitkanOleh', 'statusPenyerahan', 'diserahkanAt'],
  SppPayments: ['id', 'userId', 'tanggal', 'hari', 'bulan', 'tahun', 'jamBayar', 'proofName', 'proofDataUrl', 'status', 'createdAt', 'reviewedBy', 'reviewedAt']
};

function doGet(e) {
  ensureDatabase_();
  return jsonOut_({
    ok: true,
    data: {
      service: 'ATS Absensi Backend (Google Apps Script)',
      status: 'online',
      timestamp: new Date().toISOString()
    }
  });
}

var _reqSheetCache = {};

function doPost(e) {
  _reqSheetCache = {};
  var bodyText = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
  var req = JSON.parse(bodyText);
  var action = req.action || '';
  var payload = req.payload || {};

  var readOnlyActions = {
    ping: true,
    getSettings: true,
    getStudentDashboardData: true,
    getTeacherDashboardData: true,
    getAdminDashboardData: true,
    getRecap: true
  };

  var cacheableActions = {
    getSettings: true,
    getStudentDashboardData: true,
    getTeacherDashboardData: true,
    getAdminDashboardData: true,
    getRecap: true
  };

  var isReadOnly = Boolean(readOnlyActions[action]);
  var cache = CacheService.getScriptCache();
  var cacheVer = cache.get('ats_cache_ver') || '1';

  if (cacheableActions[action]) {
    var cacheKey = 'ats:' + cacheVer + ':' + action + ':' + JSON.stringify(payload || {});
    if (cacheKey.length <= 240) {
      var cachedJson = cache.get(cacheKey);
      if (cachedJson) {
        return ContentService.createTextOutput(cachedJson).setMimeType(ContentService.MimeType.JSON);
      }
    }
  }

  var lock = null;
  if (!isReadOnly) {
    lock = LockService.getScriptLock();
    lock.waitLock(30000);
  }

  try {
    ensureDatabase_();
    var result = dispatchAction_(action, payload);
    var outJson = JSON.stringify({ ok: true, data: result });
    if (!isReadOnly) {
      cache.put('ats_cache_ver', String(Date.now()), 21600);
    } else if (cacheableActions[action] && outJson.length < 95000) {
      var cKey = 'ats:' + cacheVer + ':' + action + ':' + JSON.stringify(payload || {});
      if (cKey.length <= 240) {
        cache.put(cKey, outJson, 45);
      }
    }
    return ContentService.createTextOutput(outJson).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return jsonOut_({ ok: false, error: err && err.message ? err.message : String(err) });
  } finally {
    _reqSheetCache = {};
    if (lock) lock.releaseLock();
  }
}

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

var APP_TZ = 'Asia/Makassar'; // WITA (UTC+8)

function formatDateISO_(date) {
  return Utilities.formatDate(date, APP_TZ, 'yyyy-MM-dd');
}

function formatTimeHM_(date) {
  return Utilities.formatDate(date, APP_TZ, 'HH:mm');
}

function parseTimeToMinutes_(hhmm) {
  var m = String(hhmm || '').trim().match(/^(\d{1,2}):(\d{2})/);
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

function getSs_() {
  return SpreadsheetApp.getActiveSpreadsheet();
}

function ensureDatabase_() {
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty('ats_db_ready_v3') === '1') {
    return;
  }
  var ss = getSs_();
  var createdAny = false;
  Object.keys(HEADERS).forEach(function (name) {
    var sheet = ss.getSheetByName(name);
    if (!sheet) {
      sheet = ss.insertSheet(name);
      sheet.getRange(1, 1, 1, HEADERS[name].length).setValues([HEADERS[name]]);
      sheet.setFrozenRows(1);
      createdAny = true;
    } else if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, HEADERS[name].length).setValues([HEADERS[name]]);
      sheet.setFrozenRows(1);
      createdAny = true;
    }
  });

  if (createdAny || readAll_(SHEET_NAMES.USERS).length === 0) {
    seedInitialData_();
  }
  props.setProperty('ats_db_ready_v3', '1');
}

function seedInitialData_() {
  var ss = getSs_();
  Object.keys(HEADERS).forEach(function (name) {
    var sh = ss.getSheetByName(name);
    if (sh.getLastRow() > 1) {
      sh.getRange(2, 1, sh.getLastRow() - 1, HEADERS[name].length).clearContent();
    }
  });

  var users = [
    ['ADMIN160604', 'Administrator ATS', 'admin', true, '!^06)$', '!^06)$', false, true, '', 'Admin']
  ];
  appendRows_(SHEET_NAMES.USERS, users);

  var settingsRows = [
    ['schoolName', 'Akatsuki Tourism School'],
    ['schoolLat', -8.670458],
    ['schoolLng', 115.212629],
    ['radiusMeter', 100],
    ['jamMasuk', '08:00'],
    ['batasTerlambat', '08:15'],
    ['jamPulang', '12:00'],
    ['batasAlpa', 2],
    ['batasIzin', 3],
    ['hariBelajar', 'Senin,Selasa,Rabu,Kamis,Jumat'],
    ['programs', 'Tokyo Class'],
    ['activeQrCode', ''],
    ['activeQrExpiresAt', 0]
  ];
  appendRows_(SHEET_NAMES.SETTINGS, settingsRows);
}

function normalizeCellValue_(header, val) {
  var sheetTz = getSs_().getSpreadsheetTimeZone() || APP_TZ;
  if (val instanceof Date && !isNaN(val.getTime())) {
    if (header === 'date' || header === 'tanggal') {
      return Utilities.formatDate(val, sheetTz, 'yyyy-MM-dd');
    }
    if (header === 'checkInTime' || header === 'checkOutTime' || header === 'jamBayar') {
      return Utilities.formatDate(val, sheetTz, 'HH:mm');
    }
    if (header === 'bulan') {
      return Utilities.formatDate(val, sheetTz, 'yyyy-MM');
    }
    return val.toISOString();
  }
  if (header === 'id' || header === 'userId' || header === 'studentId') {
    return val !== undefined && val !== null && val !== '' ? String(val) : '';
  }
  return val;
}

function readAll_(sheetName) {
  if (_reqSheetCache[sheetName]) {
    return _reqSheetCache[sheetName];
  }
  var sh = getSs_().getSheetByName(sheetName);
  var lastRow = sh.getLastRow();
  if (lastRow < 2) {
    _reqSheetCache[sheetName] = [];
    return [];
  }
  var headers = HEADERS[sheetName];
  var values = sh.getRange(2, 1, lastRow - 1, headers.length).getValues();
  var mapped = values.map(function (row, idx) {
    var obj = { _row: idx + 2 };
    headers.forEach(function (h, c) {
      obj[h] = normalizeCellValue_(h, row[c]);
    });
    return obj;
  });
  _reqSheetCache[sheetName] = mapped;
  return mapped;
}

function appendRows_(sheetName, rows) {
  if (!rows || !rows.length) return;
  delete _reqSheetCache[sheetName];
  var sh = getSs_().getSheetByName(sheetName);
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, HEADERS[sheetName].length).setValues(rows);
}

function updateRow_(sheetName, rowIndex, obj) {
  delete _reqSheetCache[sheetName];
  var sh = getSs_().getSheetByName(sheetName);
  var headers = HEADERS[sheetName];
  var rowValues = headers.map(function (h) {
    return obj[h] !== undefined && obj[h] !== null ? obj[h] : '';
  });
  sh.getRange(rowIndex, 1, 1, headers.length).setValues([rowValues]);
}

function toBool_(val) {
  return val === true || val === 'TRUE' || val === 'true' || val === 1;
}

function sanitizeUser_(u) {
  return {
    id: String(u.id),
    name: String(u.name),
    role: String(u.role),
    canAdmin: toBool_(u.canAdmin),
    mustChangePin: toBool_(u.mustChangePin),
    active: toBool_(u.active),
    boundDeviceId: u.boundDeviceId ? String(u.boundDeviceId) : null,
    kelas: u.kelas ? String(u.kelas) : ''
  };
}

function formatSettingTime_(val, fallback) {
  if (val instanceof Date && !isNaN(val.getTime())) {
    var sheetTz = getSs_().getSpreadsheetTimeZone() || APP_TZ;
    return Utilities.formatDate(val, sheetTz, 'HH:mm');
  }
  var s = String(val || '').trim();
  var m = s.match(/^(\d{1,2}):(\d{2})/);
  if (m) {
    return m[1].padStart(2, '0') + ':' + m[2];
  }
  return fallback;
}

function getSettingsMap_() {
  var rows = readAll_(SHEET_NAMES.SETTINGS);
  var map = {};
  rows.forEach(function (r) {
    map[String(r.key)] = r.value;
  });
  return {
    schoolName: String(map.schoolName || 'Akatsuki Tourism School'),
    schoolLat: Number(map.schoolLat || -8.670458),
    schoolLng: Number(map.schoolLng || 115.212629),
    radiusMeter: Number(map.radiusMeter || 100),
    jamMasuk: formatSettingTime_(map.jamMasuk, '08:00'),
    batasTerlambat: formatSettingTime_(map.batasTerlambat, '08:15'),
    jamPulang: formatSettingTime_(map.jamPulang, '12:00'),
    batasAlpa: Number(map.batasAlpa != null && map.batasAlpa !== '' ? map.batasAlpa : 2),
    batasIzin: Number(map.batasIzin != null && map.batasIzin !== '' ? map.batasIzin : 3),
    hariBelajar: String(map.hariBelajar || 'Senin,Selasa,Rabu,Kamis,Jumat').split(',').filter(Boolean),
    programs: String(map.programs || 'Tokyo Class').split(',').filter(Boolean),
    activeQrCode: String(map.activeQrCode || ''),
    activeQrExpiresAt: Number(map.activeQrExpiresAt || 0)
  };
}

function setSettingKey_(key, value) {
  var rows = readAll_(SHEET_NAMES.SETTINGS);
  var found = rows.find(function (r) {
    return String(r.key) === key;
  });
  var isTimeKey = key === 'jamMasuk' || key === 'batasTerlambat' || key === 'jamPulang';
  if (found) {
    if (isTimeKey) {
      var sh = getSs_().getSheetByName(SHEET_NAMES.SETTINGS);
      sh.getRange(found._row, 2).setNumberFormat('@');
    }
    updateRow_(SHEET_NAMES.SETTINGS, found._row, { key: key, value: String(value) });
  } else {
    appendRows_(SHEET_NAMES.SETTINGS, [[key, value]]);
    if (isTimeKey) {
      var shNew = getSs_().getSheetByName(SHEET_NAMES.SETTINGS);
      shNew.getRange(shNew.getLastRow(), 2).setNumberFormat('@');
    }
  }
}

function resetTransactionalData_(p) {
  var ss = getSs_();
  var targetDate = p && p.targetDate ? String(p.targetDate).trim() : '';

  if (targetDate) {
    var dateFilteredSheets = [
      SHEET_NAMES.SESSIONS,
      SHEET_NAMES.ATTENDANCE,
      SHEET_NAMES.LEAVES,
      SHEET_NAMES.CORRECTIONS
    ];
    dateFilteredSheets.forEach(function (name) {
      var rows = readAll_(name);
      delete _reqSheetCache[name];
      var sh = ss.getSheetByName(name);
      if (!sh) return;
      var headers = HEADERS[name];
      var kept = rows.filter(function (r) {
        return String(r.date || '') !== targetDate;
      });
      if (sh.getLastRow() > 1) {
        sh.getRange(2, 1, sh.getLastRow() - 1, headers.length).clearContent();
      }
      if (kept.length) {
        var matrix = kept.map(function (obj) {
          return headers.map(function (h) {
            return obj[h] !== undefined && obj[h] !== null ? obj[h] : '';
          });
        });
        sh.getRange(2, 1, matrix.length, headers.length).setValues(matrix);
      }
    });
    if (targetDate === formatDateISO_(new Date())) {
      setSettingKey_('activeQrCode', '');
      setSettingKey_('activeQrExpiresAt', 0);
    }
    return true;
  }

  var sheetsToClear = [
    SHEET_NAMES.SESSIONS,
    SHEET_NAMES.ATTENDANCE,
    SHEET_NAMES.LEAVES,
    SHEET_NAMES.CORRECTIONS,
    SHEET_NAMES.SP,
    SHEET_NAMES.SPP
  ];
  sheetsToClear.forEach(function (name) {
    delete _reqSheetCache[name];
    var sh = ss.getSheetByName(name);
    if (sh && sh.getLastRow() > 1) {
      sh.getRange(2, 1, sh.getLastRow() - 1, HEADERS[name].length).clearContent();
    }
  });
  setSettingKey_('activeQrCode', '');
  setSettingKey_('activeQrExpiresAt', 0);
  return true;
}

function calcDistanceMeter_(lat1, lng1, lat2, lng2) {
  var R = 6371000;
  var toRad = function (deg) {
    return (deg * Math.PI) / 180;
  };
  var dLat = toRad(lat2 - lat1);
  var dLng = toRad(lng2 - lng1);
  var a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  var c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

function dispatchAction_(action, p) {
  switch (action) {
    case 'ping':
      return { status: 'online', timestamp: new Date().toISOString() };
    case 'resetDemoData':
      return resetTransactionalData_(p);
    case 'login':
      return handleLogin_(p);
    case 'changePin':
      return handleChangePin_(p);
    case 'getSettings':
      return getSettingsMap_();
    case 'getStudentDashboardData':
      return handleGetStudentDashboard_(p);
    case 'submitStudentAttendance':
      return handleSubmitStudentAttendance_(p);
    case 'submitLeaveRequest':
      return handleSubmitLeaveRequest_(p);
    case 'getTeacherDashboardData':
      return handleGetTeacherDashboard_(p);
    case 'teacherCheckInOut':
      return handleTeacherCheckInOut_(p);
    case 'openSession':
      return handleOpenSession_(p);
    case 'rotateQrToken':
      return handleRotateQrToken_(p);
    case 'correctStudentStatus':
      return handleCorrectStudentStatus_(p);
    case 'closeSession':
      return handleCloseSession_(p);
    case 'getAdminDashboardData':
      return handleGetAdminDashboard_();
    case 'createUser':
      return handleCreateUser_(p);
    case 'importStudents':
      return handleImportStudents_(p);
    case 'updateUser':
      return handleUpdateUser_(p);
    case 'resetUserPin':
      return handleResetUserPin_(p);
    case 'resetUserDevice':
      return handleResetUserDevice_(p);
    case 'reviewLeaveRequest':
      return handleReviewLeaveRequest_(p);
    case 'getRecap':
      return handleGetRecap_(p);
    case 'updateSettings':
      return handleUpdateSettings_(p);
    case 'addProgram':
      return handleAddProgram_(p);
    case 'issueSp':
      return handleIssueSp_(p);
    case 'markSpDelivered':
      return handleMarkSpDelivered_(p);
    case 'submitSppPayment':
      return handleSubmitSppPayment_(p);
    case 'reviewSppPayment':
      return handleReviewSppPayment_(p);
    default:
      throw new Error('Aksi backend tidak dikenal: ' + action);
  }
}

function handleLogin_(p) {
  var id = String(p.id || '').trim().toUpperCase();
  var pin = String(p.pin || '').trim();
  if (!id || !pin) throw new Error('ID dan PIN wajib diisi.');

  var users = readAll_(SHEET_NAMES.USERS);
  var user = users.find(function (u) {
    return String(u.id).toUpperCase() === id;
  });
  if (!user) throw new Error('ID tidak ditemukan. Periksa kembali ID Anda.');
  if (!toBool_(user.active)) throw new Error('Akun Anda sedang dinonaktifkan. Hubungi Admin.');
  if (String(user.pin) !== pin) throw new Error('PIN salah. Silakan coba lagi.');

  if (String(user.role) === 'siswa' && p.deviceId) {
    if (!user.boundDeviceId) {
      user.boundDeviceId = p.deviceId;
      updateRow_(SHEET_NAMES.USERS, user._row, user);
    } else if (String(user.boundDeviceId) !== String(p.deviceId)) {
      throw new Error('Akun ini terikat ke perangkat lain (' + user.boundDeviceId + '). Minta Admin untuk reset ikatan HP.');
    }
  }

  return {
    user: sanitizeUser_(user),
    activeViewRole: String(user.role)
  };
}

function handleChangePin_(p) {
  var users = readAll_(SHEET_NAMES.USERS);
  var user = users.find(function (u) {
    return String(u.id) === String(p.userId);
  });
  if (!user) throw new Error('Akun tidak ditemukan.');
  if (String(p.oldPin || '').trim() !== String(user.pin)) throw new Error('PIN lama tidak sesuai.');

  var cleanNew = String(p.newPin || '').trim();
  if (!/^\d{6}$/.test(cleanNew)) throw new Error('PIN baru harus terdiri dari tepat 6 angka.');
  if (cleanNew === String(user.pin)) throw new Error('PIN baru harus berbeda dari PIN sebelumnya.');
  if (user.initialPin && cleanNew === String(user.initialPin)) {
    throw new Error('PIN baru tidak boleh sama dengan PIN awal.');
  }

  user.pin = cleanNew;
  user.mustChangePin = false;
  updateRow_(SHEET_NAMES.USERS, user._row, user);
  return sanitizeUser_(user);
}

function handleGetStudentDashboard_(p) {
  var todayDate = formatDateISO_(new Date());
  var monthPrefix = todayDate.slice(0, 7);
  var settings = getSettingsMap_();
  var sessions = readAll_(SHEET_NAMES.SESSIONS);
  var attendance = readAll_(SHEET_NAMES.ATTENDANCE);
  var leaves = readAll_(SHEET_NAMES.LEAVES);

  var todaySession = sessions.find(function (s) {
    return String(s.date) === todayDate;
  }) || null;

  var userHistory = attendance
    .filter(function (a) {
      return String(a.userId) === String(p.userId);
    })
    .sort(function (a, b) {
      return String(a.date) < String(b.date) ? 1 : -1;
    });

  var todayRecord = userHistory.find(function (a) {
    return String(a.date) === todayDate;
  }) || null;

  var counts = { Hadir: 0, Terlambat: 0, Izin: 0, Sakit: 0, Alpa: 0 };
  var monthRecords = userHistory.filter(function (a) {
    return String(a.date).indexOf(monthPrefix) === 0;
  });
  monthRecords.forEach(function (r) {
    if (counts.hasOwnProperty(r.status)) counts[r.status]++;
  });

  var batasAlpa = Number(settings.batasAlpa != null ? settings.batasAlpa : 2);
  var batasIzin = Number(settings.batasIzin != null ? settings.batasIzin : 3);
  var alpaState = counts.Alpa > batasAlpa ? 'exceeded' : counts.Alpa === batasAlpa ? 'warning' : 'normal';
  var izinState = counts.Izin > batasIzin ? 'exceeded' : counts.Izin === batasIzin ? 'warning' : 'normal';

  var userLeaves = leaves
    .filter(function (lr) {
      return String(lr.userId) === String(p.userId);
    })
    .sort(function (a, b) {
      return String(a.createdAt) < String(b.createdAt) ? 1 : -1;
    });

  var spAll = readAll_(SHEET_NAMES.SP);
  var studentSps = spAll
    .filter(function (sp) {
      return String(sp.userId) === String(p.userId);
    })
    .sort(function (a, b) {
      return String(a.tanggal) < String(b.tanggal) ? 1 : -1;
    });

  var sppAll = readAll_(SHEET_NAMES.SPP);
  var studentSpps = sppAll
    .filter(function (spp) {
      return String(spp.userId) === String(p.userId);
    })
    .sort(function (a, b) {
      return String(a.createdAt) < String(b.createdAt) ? 1 : -1;
    });

  return {
    settings: settings,
    todayDate: todayDate,
    todaySession: todaySession,
    todayRecord: todayRecord,
    monthSummary: {
      month: monthPrefix,
      counts: counts,
      batasAlpa: batasAlpa,
      batasIzin: batasIzin,
      alpaState: alpaState,
      izinState: izinState
    },
    history: userHistory,
    leaveRequests: userLeaves,
    spList: studentSps,
    sppPayments: studentSpps,
    deviceId: p.deviceId || ''
  };
}

function handleSubmitStudentAttendance_(p) {
  var users = readAll_(SHEET_NAMES.USERS);
  var user = users.find(function (u) {
    return String(u.id) === String(p.userId);
  });
  if (!user || !toBool_(user.active)) throw new Error('Akun tidak aktif atau tidak ditemukan.');

  var now = new Date();
  var todayDate = formatDateISO_(now);
  var timeStr = formatTimeHM_(now);
  var settings = getSettingsMap_();
  var demo = p.demoOutcome || '';

  if (demo === 'di_luar_lokasi') {
    throw new Error('[Mode Demo] Di luar lokasi sekolah. Jarak Anda ' + (settings.radiusMeter + 145) + ' m (maksimal ' + settings.radiusMeter + ' m).');
  }
  if (demo === 'qr_kedaluwarsa') {
    throw new Error('[Mode Demo] Kode QR sudah kedaluwarsa (lebih dari 30 detik). Pindai QR terbaru di layar Guru.');
  }
  if (demo === 'sudah_absen') {
    throw new Error('[Mode Demo] Anda sudah melakukan Absen Masuk pada sesi hari ini.');
  }

  var sessions = readAll_(SHEET_NAMES.SESSIONS);
  var todaySession = sessions.find(function (s) {
    return String(s.date) === todayDate;
  });

  if (demo === 'berhasil' || demo === 'terlambat') {
    if (!todaySession || String(todaySession.status) !== 'open') {
      var newSes = ['SES-' + todayDate, todayDate, 'G001', now.toISOString(), '', 'open', ''];
      appendRows_(SHEET_NAMES.SESSIONS, [newSes]);
      todaySession = { id: 'SES-' + todayDate, date: todayDate, status: 'open' };
    }
  }

  if (!todaySession || String(todaySession.status) !== 'open') {
    throw new Error('Sesi absensi hari ini belum dibuka oleh Guru.');
  }

  if (user.boundDeviceId && p.deviceId && String(user.boundDeviceId) !== String(p.deviceId)) {
    throw new Error('Perangkat tidak cocok dengan HP terikat (' + user.boundDeviceId + ').');
  }

  var distanceMeter = 0;
  var outOfRange = false;
  if (!demo) {
    if (!p.qrPayload) throw new Error('Silakan pindai QR terlebih dahulu.');
    if (p.qrPayload !== 'SIMULASI_QR_VALID') {
      if (!settings.activeQrCode || String(p.qrPayload) !== settings.activeQrCode || Date.now() > settings.activeQrExpiresAt) {
        throw new Error('QR tidak valid atau sudah kedaluwarsa. Pindai QR terbaru di layar Guru.');
      }
    }
  }

  var attendance = readAll_(SHEET_NAMES.ATTENDANCE);
  var existing = attendance.find(function (a) {
    return String(a.userId) === String(user.id) && String(a.date) === todayDate;
  });

  if (p.action === 'masuk') {
    if (existing && existing.checkInTime && !demo) {
      throw new Error('Anda sudah melakukan Absen Masuk pada sesi ini.');
    }
    var status = 'Hadir';
    var recTime = timeStr;
    var noteText = demo ? 'Dicatat via Mode Demo (' + demo + ')' : '';
    if (demo === 'terlambat') {
      status = 'Terlambat';
      recTime = '08:25';
    } else if (demo === 'berhasil') {
      status = 'Hadir';
      recTime = '07:55';
    } else if (outOfRange) {
      status = 'Alpa';
      noteText = 'Di luar jangkauan (' + distanceMeter + ' m > ' + settings.radiusMeter + ' m)';
    } else {
      var nowMin = parseTimeToMinutes_(timeStr);
      var lateMin = parseTimeToMinutes_(settings.batasTerlambat);
      if (nowMin !== null && lateMin !== null && nowMin > lateMin) {
        status = 'Terlambat';
      }
    }

    var recObj = {
      id: 'ATT-' + todayDate + '-' + user.id,
      sessionId: todaySession.id,
      date: todayDate,
      userId: user.id,
      status: status,
      checkInTime: recTime,
      checkOutTime: existing ? existing.checkOutTime : '',
      distanceMeter: distanceMeter,
      note: noteText
    };
    if (existing) {
      updateRow_(SHEET_NAMES.ATTENDANCE, existing._row, recObj);
    } else {
      appendRows_(SHEET_NAMES.ATTENDANCE, [[
        recObj.id, recObj.sessionId, recObj.date, recObj.userId, recObj.status,
        recObj.checkInTime, recObj.checkOutTime, recObj.distanceMeter, recObj.note
      ]]);
    }
    return {
      message: 'Absen Masuk berhasil (' + status + ') pada pukul ' + recTime + '.',
      record: recObj,
      distanceMeter: 0,
      outOfRange: false
    };
  }

  if (p.action === 'pulang') {
    if (!existing || !existing.checkInTime) {
      throw new Error('Absen Pulang hanya bisa dilakukan setelah Absen Masuk.');
    }
    if (existing.checkOutTime && !demo) {
      throw new Error('Anda sudah melakukan Absen Pulang pada sesi ini.');
    }
    existing.checkOutTime = demo === 'berhasil' ? '16:05' : timeStr;
    updateRow_(SHEET_NAMES.ATTENDANCE, existing._row, existing);
    return {
      message: 'Absen Pulang berhasil dicatat pada ' + existing.checkOutTime + '.',
      record: existing,
      distanceMeter: distanceMeter
    };
  }

  throw new Error('Aksi absensi tidak dikenal.');
}

function getOrCreateProofFolder_() {
  var props = PropertiesService.getScriptProperties();
  var folderId = props.getProperty('ats_proof_folder_id');
  if (folderId) {
    try {
      return DriveApp.getFolderById(folderId);
    } catch (e) {}
  }
  var folders = DriveApp.getFoldersByName('ATS_Bukti_Absensi');
  var folder = folders.hasNext() ? folders.next() : DriveApp.createFolder('ATS_Bukti_Absensi');
  props.setProperty('ats_proof_folder_id', folder.getId());
  return folder;
}

function saveProofToDrive_(dataUrl, fileName, prefix) {
  var raw = String(dataUrl || '').trim();
  if (!raw) return '';
  if (raw.indexOf('http://') === 0 || raw.indexOf('https://') === 0) return raw;
  var match = raw.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) return raw;

  try {
    var mimeType = match[1];
    var bytes = Utilities.base64Decode(match[2]);
    var cleanName = (prefix || 'BUKTI') + '_' + Date.now() + '_' + (fileName || 'foto.jpg').replace(/[^a-zA-Z0-9._-]/g, '_');
    var blob = Utilities.newBlob(bytes, mimeType, cleanName);
    var folder = getOrCreateProofFolder_();
    var file = folder.createFile(blob);
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    return 'https://drive.google.com/thumbnail?id=' + file.getId() + '&sz=w1200';
  } catch (e) {
    return raw;
  }
}

function handleSubmitLeaveRequest_(p) {
  var date = String(p.date || '').trim();
  var type = p.type === 'Sakit' ? 'Sakit' : 'Izin';
  var reason = String(p.reason || '').trim();
  if (!date) throw new Error('Tanggal izin/sakit wajib diisi.');
  if (!reason) throw new Error('Alasan wajib diisi.');

  var id = 'IZN-' + String(Date.now()).slice(-6);
  var createdAt = new Date().toISOString();
  var proofUrl = saveProofToDrive_(p.proofDataUrl, p.proofName, 'IZIN_' + p.userId);
  appendRows_(SHEET_NAMES.LEAVES, [[
    id, p.userId, date, type, reason, p.proofName || '', proofUrl, 'Menunggu', createdAt, '', ''
  ]]);

  var attendance = readAll_(SHEET_NAMES.ATTENDANCE);
  var existingAtt = attendance.find(function (a) {
    return String(a.userId) === String(p.userId) && String(a.date) === date;
  });
  if (!existingAtt) {
    appendRows_(SHEET_NAMES.ATTENDANCE, [[
      'ATT-' + date + '-' + p.userId,
      'SES-' + date,
      date,
      p.userId,
      'Menunggu Persetujuan',
      '',
      '',
      '',
      'Menunggu persetujuan admin (' + type + '): ' + reason
    ]]);
  } else if (String(existingAtt.status) === 'Alpa') {
    existingAtt.status = 'Menunggu Persetujuan';
    existingAtt.note = 'Menunggu persetujuan admin (' + type + '): ' + reason;
    updateRow_(SHEET_NAMES.ATTENDANCE, existingAtt._row, existingAtt);
  }
  return { id: id, status: 'Menunggu' };
}

function handleGetTeacherDashboard_(p) {
  var todayDate = formatDateISO_(new Date());
  var settings = getSettingsMap_();
  var sessions = readAll_(SHEET_NAMES.SESSIONS);
  var attendance = readAll_(SHEET_NAMES.ATTENDANCE);
  var users = readAll_(SHEET_NAMES.USERS);

  var todaySession = sessions.find(function (s) {
    return String(s.date) === todayDate;
  }) || null;

  var teacherRecord = attendance.find(function (a) {
    return String(a.userId) === String(p.teacherId) && String(a.date) === todayDate;
  }) || null;

  var students = users
    .filter(function (u) {
      return String(u.role) === 'siswa' && toBool_(u.active);
    })
    .map(function (s) {
      var att = attendance.find(function (a) {
        return String(a.userId) === String(s.id) && String(a.date) === todayDate;
      }) || null;
      return { id: String(s.id), name: String(s.name), kelas: String(s.kelas), attendance: att };
    });

  var sessionHistory = sessions
    .slice()
    .sort(function (a, b) {
      return String(a.date) < String(b.date) ? 1 : -1;
    })
    .map(function (ses) {
      var recs = attendance.filter(function (a) {
        return String(a.date) === String(ses.date) && String(a.userId) !== String(p.teacherId);
      });
      var sum = { Hadir: 0, Terlambat: 0, Izin: 0, Sakit: 0, Alpa: 0 };
      recs.forEach(function (r) {
        if (sum.hasOwnProperty(r.status)) sum[r.status]++;
      });
      ses.summary = sum;
      return ses;
    });

  return {
    settings: settings,
    todayDate: todayDate,
    todaySession: todaySession,
    teacherRecord: teacherRecord,
    students: students,
    sessionHistory: sessionHistory
  };
}

function handleTeacherCheckInOut_(p) {
  var now = new Date();
  var todayDate = formatDateISO_(now);
  var timeStr = formatTimeHM_(now);
  var settings = getSettingsMap_();
  var dist = 0;

  var attendance = readAll_(SHEET_NAMES.ATTENDANCE);
  var existing = attendance.find(function (a) {
    return String(a.userId) === String(p.teacherId) && String(a.date) === todayDate;
  });

  if (p.action === 'masuk') {
    if (existing && existing.checkInTime) throw new Error('Anda sudah Absen Masuk hari ini.');
    var nowMinT = parseTimeToMinutes_(timeStr);
    var lateMinT = parseTimeToMinutes_(settings.batasTerlambat);
    var status = (nowMinT !== null && lateMinT !== null && nowMinT > lateMinT) ? 'Terlambat' : 'Hadir';
    var rec = {
      id: 'ATT-' + todayDate + '-' + p.teacherId,
      sessionId: 'SES-' + todayDate,
      date: todayDate,
      userId: p.teacherId,
      status: status,
      checkInTime: timeStr,
      checkOutTime: '',
      distanceMeter: dist,
      note: ''
    };
    if (existing) updateRow_(SHEET_NAMES.ATTENDANCE, existing._row, rec);
    else appendRows_(SHEET_NAMES.ATTENDANCE, [[rec.id, rec.sessionId, rec.date, rec.userId, rec.status, rec.checkInTime, '', dist, '']]);
    return { message: 'Absen Masuk guru tercatat (' + status + ') pukul ' + timeStr + '.', record: rec };
  }

  if (p.action === 'pulang') {
    if (!existing || !existing.checkInTime) throw new Error('Absen Pulang hanya bisa setelah Absen Masuk.');
    if (existing.checkOutTime) throw new Error('Anda sudah Absen Pulang hari ini.');
    existing.checkOutTime = timeStr;
    updateRow_(SHEET_NAMES.ATTENDANCE, existing._row, existing);
    return { message: 'Absen Pulang guru tercatat pukul ' + timeStr + '.', record: existing };
  }

  throw new Error('Aksi tidak valid.');
}

function handleOpenSession_(p) {
  var now = new Date();
  var todayDate = formatDateISO_(now);
  var sessions = readAll_(SHEET_NAMES.SESSIONS);
  var existing = sessions.find(function (s) {
    return String(s.date) === todayDate;
  });
  if (existing && String(existing.status) === 'closed') {
    throw new Error('Sesi hari ini sudah ditutup dan tidak dapat dibuka ulang.');
  }
  if (existing && String(existing.status) === 'open') {
    return existing;
  }

  var id = 'SES-' + todayDate;
  var openedAt = now.toISOString();
  appendRows_(SHEET_NAMES.SESSIONS, [[id, todayDate, p.teacherId, openedAt, '', 'open', '']]);
  handleRotateQrToken_(p);
  return { id: id, date: todayDate, openedBy: p.teacherId, openedAt: openedAt, status: 'open' };
}

function handleRotateQrToken_(p) {
  var todayDate = formatDateISO_(new Date());
  var sessions = readAll_(SHEET_NAMES.SESSIONS);
  var existing = sessions.find(function (s) {
    return String(s.date) === todayDate && String(s.status) === 'open';
  });
  if (!existing) throw new Error('Buka sesi terlebih dahulu sebelum menampilkan QR.');

  var code = 'ATS-' + todayDate + '-' + Math.random().toString(36).substring(2, 8).toUpperCase();
  var expiresAt = Date.now() + 30000;
  setSettingKey_('activeQrCode', code);
  setSettingKey_('activeQrExpiresAt', expiresAt);
  return { code: code, expiresAt: expiresAt };
}

function handleCorrectStudentStatus_(p) {
  var reason = String(p.reason || '').trim();
  if (!reason) throw new Error('Alasan koreksi wajib diisi.');
  var allowed = ['Hadir', 'Terlambat', 'Izin', 'Sakit', 'Alpa'];
  if (allowed.indexOf(p.newStatus) === -1) throw new Error('Status tidak valid.');

  var users = readAll_(SHEET_NAMES.USERS);
  var teacher = users.find(function (u) {
    return String(u.id) === String(p.teacherId);
  });

  var attendance = readAll_(SHEET_NAMES.ATTENDANCE);
  var existing = attendance.find(function (a) {
    return String(a.userId) === String(p.studentId) && String(a.date) === String(p.date);
  });

  var oldStatus = existing ? String(existing.status) : 'Belum Absen';
  if (existing) {
    existing.status = p.newStatus;
    existing.note = 'Koreksi: ' + reason;
    updateRow_(SHEET_NAMES.ATTENDANCE, existing._row, existing);
  } else {
    appendRows_(SHEET_NAMES.ATTENDANCE, [[
      'ATT-' + p.date + '-' + p.studentId, 'SES-' + p.date, p.date, p.studentId,
      p.newStatus, '', '', '', 'Koreksi: ' + reason
    ]]);
  }

  appendRows_(SHEET_NAMES.CORRECTIONS, [[
    'COR-' + String(Date.now()).slice(-6),
    teacher ? teacher.name + ' (' + teacher.id + ')' : p.teacherId,
    new Date().toISOString(),
    p.studentId,
    p.date,
    oldStatus,
    p.newStatus,
    reason
  ]]);
  return true;
}

function handleCloseSession_(p) {
  var todayDate = formatDateISO_(new Date());
  var sessions = readAll_(SHEET_NAMES.SESSIONS);
  var ses = sessions.find(function (s) {
    return String(s.date) === todayDate && String(s.status) === 'open';
  });
  if (!ses) throw new Error('Tidak ada sesi aktif yang bisa ditutup.');

  var users = readAll_(SHEET_NAMES.USERS);
  var attendance = readAll_(SHEET_NAMES.ATTENDANCE);
  var leaves = readAll_(SHEET_NAMES.LEAVES);

  var activeStudents = users.filter(function (u) {
    return String(u.role) === 'siswa' && toBool_(u.active);
  });

  var alpaCount = 0;
  var existingAlpaCount = 0;
  var rowsToAdd = [];
  activeStudents.forEach(function (stu) {
    var existingAtt = attendance.find(function (a) {
      return String(a.userId) === String(stu.id) && String(a.date) === todayDate;
    });
    if (existingAtt) {
      if (String(existingAtt.status) === 'Alpa') existingAlpaCount++;
    } else {
      var approved = leaves.find(function (lr) {
        return String(lr.userId) === String(stu.id) && String(lr.date) === todayDate && String(lr.status) === 'Disetujui';
      });
      var pendingLeave = !approved ? leaves.find(function (lr) {
        return String(lr.userId) === String(stu.id) && String(lr.date) === todayDate && String(lr.status) === 'Menunggu';
      }) : null;
      var finalStatus = approved ? String(approved.type) : (pendingLeave ? 'Menunggu Persetujuan' : 'Alpa');
      if (finalStatus === 'Alpa') alpaCount++;
      rowsToAdd.push([
        'ATT-' + todayDate + '-' + stu.id,
        ses.id,
        todayDate,
        stu.id,
        finalStatus,
        '',
        '',
        '',
        approved
          ? 'Otomatis dari izin disetujui'
          : (pendingLeave ? 'Menunggu persetujuan admin (' + pendingLeave.type + '): ' + pendingLeave.reason : 'Otomatis Alpa saat tutup sesi')
      ]);
    }
  });
  appendRows_(SHEET_NAMES.ATTENDANCE, rowsToAdd);

  sessions.forEach(function (sItem) {
    if (String(sItem.date) === todayDate && String(sItem.status) === 'open') {
      sItem.status = 'closed';
      sItem.closedAt = new Date().toISOString();
      sItem.closedBy = p.teacherId;
      updateRow_(SHEET_NAMES.SESSIONS, sItem._row, sItem);
    }
  });
  setSettingKey_('activeQrCode', '');
  setSettingKey_('activeQrExpiresAt', 0);

  return {
    session: ses,
    alpaCount: alpaCount,
    existingAlpaCount: existingAlpaCount,
    totalAlpaCount: alpaCount + existingAlpaCount
  };
}

function handleGetAdminDashboard_() {
  var todayDate = formatDateISO_(new Date());
  var users = readAll_(SHEET_NAMES.USERS);
  var sessions = readAll_(SHEET_NAMES.SESSIONS);
  var attendance = readAll_(SHEET_NAMES.ATTENDANCE);
  var leaves = readAll_(SHEET_NAMES.LEAVES);
  var corrections = readAll_(SHEET_NAMES.CORRECTIONS);
  var settings = getSettingsMap_();

  var todaySession = sessions.find(function (s) {
    return String(s.date) === todayDate;
  }) || null;

  var activeStudents = users.filter(function (u) {
    return String(u.role) === 'siswa' && toBool_(u.active);
  });

  var counts = { Hadir: 0, Terlambat: 0, Izin: 0, Sakit: 0, Alpa: 0 };
  activeStudents.forEach(function (stu) {
    var rec = attendance.find(function (a) {
      return String(a.userId) === String(stu.id) && String(a.date) === todayDate;
    });
    if (rec && counts.hasOwnProperty(rec.status)) counts[rec.status]++;
  });

  var userMap = {};
  users.forEach(function (u) {
    userMap[String(u.id)] = u;
  });

  var attendanceList = attendance
    .slice()
    .sort(function (a, b) {
      return String(a.date) < String(b.date) ? 1 : -1;
    })
    .map(function (a) {
      var u = userMap[String(a.userId)];
      a.userName = u ? String(u.name) : String(a.userId);
      a.userRole = u ? String(u.role) : '-';
      return a;
    });

  var leaveRequests = leaves
    .slice()
    .sort(function (a, b) {
      return String(a.createdAt) < String(b.createdAt) ? 1 : -1;
    })
    .map(function (lr) {
      var u = userMap[String(lr.userId)];
      lr.userName = u ? String(u.name) : String(lr.userId);
      lr.userKelas = u ? String(u.kelas) : '';
      return lr;
    });

  var pendingLeavesCount = leaveRequests.filter(function (lr) {
    return String(lr.status) === 'Menunggu';
  }).length;

  var currentMonth = todayDate.slice(0, 7);
  var batasAlpa = Number(settings.batasAlpa != null ? settings.batasAlpa : 2);
  var batasIzin = Number(settings.batasIzin != null ? settings.batasIzin : 3);
  var allSp = readAll_(SHEET_NAMES.SP);

  var limitAlerts = [];
  var needSpList = [];

  activeStudents.forEach(function (stu) {
    var recs = attendance.filter(function (a) {
      return String(a.userId) === String(stu.id) && String(a.date).indexOf(currentMonth) === 0;
    });
    var alpaCount = 0;
    var izinCount = 0;
    recs.forEach(function (r) {
      if (r.status === 'Alpa') alpaCount++;
      else if (r.status === 'Izin') izinCount++;
    });
    var alpaState = alpaCount > batasAlpa ? 'exceeded' : alpaCount === batasAlpa ? 'warning' : 'normal';
    var izinState = izinCount > batasIzin ? 'exceeded' : izinCount === batasIzin ? 'warning' : 'normal';

    if (alpaState !== 'normal' || izinState !== 'normal') {
      limitAlerts.push({
        id: String(stu.id),
        name: String(stu.name),
        kelas: String(stu.kelas),
        alpaCount: alpaCount,
        batasAlpa: batasAlpa,
        alpaState: alpaState,
        izinCount: izinCount,
        batasIzin: batasIzin,
        izinState: izinState
      });
    }

    if (alpaState === 'exceeded' || izinState === 'exceeded') {
      var alreadyHasSp = allSp.some(function (sp) {
        return String(sp.userId) === String(stu.id) && String(sp.bulan) === currentMonth;
      });
      if (!alreadyHasSp) {
        var reasons = [];
        if (alpaState === 'exceeded') reasons.push('Alpa melebihi batas bulanan (' + alpaCount + ' dari ' + batasAlpa + ')');
        if (izinState === 'exceeded') reasons.push('Izin melebihi batas bulanan (' + izinCount + ' dari ' + batasIzin + ')');
        needSpList.push({
          id: String(stu.id),
          name: String(stu.name),
          kelas: String(stu.kelas),
          bulan: currentMonth,
          alpaCount: alpaCount,
          izinCount: izinCount,
          autoReason: reasons.join('; ')
        });
      }
    }
  });

  var spList = allSp
    .slice()
    .sort(function (a, b) {
      return String(a.tanggal) < String(b.tanggal) ? 1 : -1;
    })
    .map(function (sp) {
      var u = userMap[String(sp.userId)];
      sp.userName = u ? String(u.name) : String(sp.userId);
      sp.userKelas = u ? String(u.kelas) : '';
      return sp;
    });

  var sppAll = readAll_(SHEET_NAMES.SPP);
  var sppPayments = sppAll
    .slice()
    .sort(function (a, b) {
      return String(a.createdAt) < String(b.createdAt) ? 1 : -1;
    })
    .map(function (spp) {
      var u = userMap[String(spp.userId)];
      spp.userName = u ? String(u.name) : String(spp.userId);
      spp.userKelas = u ? String(u.kelas) : '';
      return spp;
    });

  var pendingSppCount = sppPayments.filter(function (spp) {
    return String(spp.status) === 'Menunggu';
  }).length;

  return {
    todayDate: todayDate,
    currentMonth: currentMonth,
    todaySession: todaySession,
    totalActiveStudents: activeStudents.length,
    todayCounts: counts,
    pendingLeavesCount: pendingLeavesCount,
    pendingSppCount: pendingSppCount,
    limitAlerts: limitAlerts,
    needSpList: needSpList,
    spList: spList,
    sppPayments: sppPayments,
    programs: settings.programs || ['Tokyo Class'],
    users: users.map(function (u) {
      var su = sanitizeUser_(u);
      su.pin = u.pin ? String(u.pin) : '';
      return su;
    }),
    attendanceList: attendanceList,
    leaveRequests: leaveRequests,
    correctionLogs: corrections.slice().reverse(),
    settings: settings
  };
}

function handleCreateUser_(p) {
  var id = String(p.id || '').trim().toUpperCase();
  var name = String(p.name || '').trim();
  var role = p.role === 'guru' ? 'guru' : p.role === 'admin' ? 'admin' : 'siswa';
  var kelas = String(p.kelas || '').trim();
  var pin = String(p.pin || '').trim() || (role === 'siswa' ? '123456' : '654321');

  if (!id || !name) throw new Error('ID dan Nama wajib diisi.');
  if (!/^\d{6}$/.test(pin)) throw new Error('PIN awal harus terdiri dari 6 angka.');

  var users = readAll_(SHEET_NAMES.USERS);
  if (users.some(function (u) { return String(u.id).toUpperCase() === id; })) {
    throw new Error('ID ' + id + ' sudah terdaftar.');
  }

  var row = [
    id, name, role, role === 'admin', pin, pin, role !== 'admin', true, '',
    kelas || (role === 'siswa' ? 'Tokyo Class' : 'Pengampu')
  ];
  appendRows_(SHEET_NAMES.USERS, [row]);
  return sanitizeUser_({ id: id, name: name, role: role, canAdmin: role === 'admin', mustChangePin: role !== 'admin', active: true, boundDeviceId: '', kelas: row[9] });
}

function handleUpdateUser_(p) {
  var users = readAll_(SHEET_NAMES.USERS);
  var user = users.find(function (u) {
    return String(u.id) === String(p.id);
  });
  if (!user) throw new Error('Pengguna tidak ditemukan.');
  if (p.name !== undefined) {
    var cleanName = String(p.name).trim();
    if (!cleanName) throw new Error('Nama tidak boleh kosong.');
    user.name = cleanName;
  }
  if (p.kelas !== undefined) user.kelas = String(p.kelas).trim();
  if (p.role !== undefined && ['siswa', 'guru', 'admin'].indexOf(p.role) !== -1) {
    user.role = p.role;
    user.canAdmin = p.role === 'admin';
  }
  if (typeof p.active === 'boolean') user.active = p.active;
  updateRow_(SHEET_NAMES.USERS, user._row, user);
  return sanitizeUser_(user);
}

function handleResetUserPin_(p) {
  var users = readAll_(SHEET_NAMES.USERS);
  var user = users.find(function (u) {
    return String(u.id) === String(p.userId);
  });
  if (!user) throw new Error('Pengguna tidak ditemukan.');
  var defaultPin = String(user.role) === 'siswa' ? '123456' : '654321';
  user.pin = defaultPin;
  user.initialPin = defaultPin;
  user.mustChangePin = String(user.role) !== 'admin';
  updateRow_(SHEET_NAMES.USERS, user._row, user);
  return defaultPin;
}

function handleResetUserDevice_(p) {
  var users = readAll_(SHEET_NAMES.USERS);
  var user = users.find(function (u) {
    return String(u.id) === String(p.userId);
  });
  if (!user) throw new Error('Pengguna tidak ditemukan.');
  user.boundDeviceId = '';
  updateRow_(SHEET_NAMES.USERS, user._row, user);
  return true;
}

function handleReviewLeaveRequest_(p) {
  var leaves = readAll_(SHEET_NAMES.LEAVES);
  var req = leaves.find(function (lr) {
    return String(lr.id) === String(p.requestId);
  });
  if (!req) throw new Error('Pengajuan izin tidak ditemukan.');
  if (p.status !== 'Disetujui' && p.status !== 'Ditolak') throw new Error('Status persetujuan tidak valid.');

  req.status = p.status;
  req.reviewedBy = p.reviewerId;
  req.reviewedAt = new Date().toISOString();
  updateRow_(SHEET_NAMES.LEAVES, req._row, req);

  var attendance = readAll_(SHEET_NAMES.ATTENDANCE);
  var existingAtt = attendance.find(function (a) {
    return String(a.userId) === String(req.userId) && String(a.date) === String(req.date);
  });

  if (p.status === 'Disetujui') {
    if (!existingAtt) {
      appendRows_(SHEET_NAMES.ATTENDANCE, [[
        'ATT-' + req.date + '-' + req.userId, 'SES-' + req.date, req.date, req.userId,
        req.type, '', '', '', 'Izin disetujui: ' + req.reason
      ]]);
    } else if (String(existingAtt.status) === 'Alpa' || String(existingAtt.status) === 'Menunggu Persetujuan') {
      existingAtt.status = req.type;
      existingAtt.note = 'Izin disetujui: ' + req.reason;
      updateRow_(SHEET_NAMES.ATTENDANCE, existingAtt._row, existingAtt);
    }
  } else if (p.status === 'Ditolak') {
    if (!existingAtt) {
      appendRows_(SHEET_NAMES.ATTENDANCE, [[
        'ATT-' + req.date + '-' + req.userId, 'SES-' + req.date, req.date, req.userId,
        'Alpa', '', '', '', 'Izin ditolak: ' + req.reason
      ]]);
    } else if (
      String(existingAtt.status) === 'Menunggu Persetujuan' ||
      String(existingAtt.status) === 'Izin' ||
      String(existingAtt.status) === 'Sakit'
    ) {
      existingAtt.status = 'Alpa';
      existingAtt.note = 'Izin ditolak: ' + req.reason;
      updateRow_(SHEET_NAMES.ATTENDANCE, existingAtt._row, existingAtt);
    }
  }
  return req;
}

function handleGetRecap_(p) {
  var month = p.month || formatDateISO_(new Date()).slice(0, 7);
  var targetUserId = p.userId || 'ALL';
  var limitFilter = p.limitFilter || 'ALL';
  var settings = getSettingsMap_();
  var batasAlpa = Number(settings.batasAlpa != null ? settings.batasAlpa : 2);
  var batasIzin = Number(settings.batasIzin != null ? settings.batasIzin : 3);
  var users = readAll_(SHEET_NAMES.USERS);
  var attendance = readAll_(SHEET_NAMES.ATTENDANCE);
  var spAll = readAll_(SHEET_NAMES.SP);

  var targetUsers = users.filter(function (u) {
    if (String(u.role) !== 'siswa') return false;
    if (targetUserId !== 'ALL') return String(u.id) === String(targetUserId);
    return true;
  });

  var rows = targetUsers
    .map(function (u) {
      var recs = attendance.filter(function (a) {
        return String(a.userId) === String(u.id) && String(a.date).indexOf(month) === 0;
      });
      var c = { Hadir: 0, Terlambat: 0, Izin: 0, Sakit: 0, Alpa: 0 };
      recs.forEach(function (r) {
        if (c.hasOwnProperty(r.status)) c[r.status]++;
      });
      var alpaState = c.Alpa > batasAlpa ? 'exceeded' : c.Alpa === batasAlpa ? 'warning' : 'normal';
      var izinState = c.Izin > batasIzin ? 'exceeded' : c.Izin === batasIzin ? 'warning' : 'normal';
      var monthSps = spAll.filter(function (sp) {
        return String(sp.userId) === String(u.id) && String(sp.bulan) === String(month);
      });
      var spStatus = 'none';
      var spLabel = '-';
      if (monthSps.length > 0) {
        spStatus = 'red';
        spLabel = monthSps.map(function (s) { return s.nomor; }).join(', ');
      } else if (alpaState === 'exceeded' || izinState === 'exceeded') {
        spStatus = 'yellow';
        spLabel = 'Perlu SP';
      } else if (alpaState === 'warning' || izinState === 'warning') {
        spStatus = 'yellow';
        spLabel = 'Peringatan';
      }
      return {
        id: String(u.id),
        name: String(u.name),
        kelas: String(u.kelas),
        Hadir: c.Hadir,
        Terlambat: c.Terlambat,
        Izin: c.Izin,
        Sakit: c.Sakit,
        Alpa: c.Alpa,
        alpaState: alpaState,
        izinState: izinState,
        spStatus: spStatus,
        spLabel: spLabel,
        reachesOrExceedsLimit: alpaState !== 'normal' || izinState !== 'normal'
      };
    })
    .filter(function (r) {
      if (limitFilter === 'LIMIT_ONLY') return r.reachesOrExceedsLimit;
      return true;
    });

  return { month: month, batasAlpa: batasAlpa, batasIzin: batasIzin, rows: rows };
}

function handleUpdateSettings_(p) {
  var current = getSettingsMap_();
  var lat = p.schoolLat !== undefined && p.schoolLat !== '' ? Number(p.schoolLat) : current.schoolLat;
  var lng = p.schoolLng !== undefined && p.schoolLng !== '' ? Number(p.schoolLng) : current.schoolLng;
  var radius = p.radiusMeter !== undefined && p.radiusMeter !== '' ? Number(p.radiusMeter) : current.radiusMeter;
  var batasAlpa = Number(p.batasAlpa != null ? p.batasAlpa : 2);
  var batasIzin = Number(p.batasIzin != null ? p.batasIzin : 3);
  if (isNaN(lat) || isNaN(lng)) { lat = -8.670458; lng = 115.212629; }
  if (isNaN(radius) || radius < 10) { radius = 100; }
  if (isNaN(batasAlpa) || batasAlpa < 1 || isNaN(batasIzin) || batasIzin < 1) {
    throw new Error('Batas Alpa dan Izin minimal 1.');
  }

  setSettingKey_('schoolLat', Number(lat.toFixed(6)));
  setSettingKey_('schoolLng', Number(lng.toFixed(6)));
  setSettingKey_('radiusMeter', Math.round(radius));
  setSettingKey_('jamMasuk', formatSettingTime_(p.jamMasuk, '08:00'));
  setSettingKey_('batasTerlambat', formatSettingTime_(p.batasTerlambat, '08:15'));
  setSettingKey_('jamPulang', formatSettingTime_(p.jamPulang, '12:00'));
  setSettingKey_('batasAlpa', Math.round(batasAlpa));
  setSettingKey_('batasIzin', Math.round(batasIzin));
  if (Array.isArray(p.hariBelajar) && p.hariBelajar.length) {
    setSettingKey_('hariBelajar', p.hariBelajar.join(','));
  }
  return getSettingsMap_();
}

function handleAddProgram_(p) {
  var clean = String(p.programName || '').trim();
  if (!clean) throw new Error('Nama program wajib diisi.');
  var settings = getSettingsMap_();
  var programs = settings.programs || ['Tokyo Class'];
  if (programs.some(function (x) { return x.toLowerCase() === clean.toLowerCase(); })) {
    throw new Error('Program "' + clean + '" sudah ada.');
  }
  programs.push(clean);
  setSettingKey_('programs', programs.join(','));
  return programs;
}

function handleIssueSp_(p) {
  var alasan = String(p.alasan || '').trim();
  if (!alasan) throw new Error('Alasan SP wajib diisi.');
  var spAll = readAll_(SHEET_NAMES.SP);
  var nextNum = String(spAll.length + 1).padStart(3, '0');
  var todayStr = formatDateISO_(new Date());
  var bulan = p.bulan || todayStr.slice(0, 7);
  var users = readAll_(SHEET_NAMES.USERS);
  var adminUser = users.find(function (u) { return String(u.id) === String(p.adminId); });
  var id = 'SP-' + nextNum + '-' + String(Date.now()).slice(-4);
  var nomor = 'SP-' + nextNum + '/ATS/' + bulan;
  var diterbitkanOleh = adminUser ? adminUser.name + ' (' + adminUser.id + ')' : p.adminId;
  var catatan = String(p.catatanAdmin || '').trim();

  appendRows_(SHEET_NAMES.SP, [[
    id, nomor, todayStr, p.userId, bulan, alasan, catatan, diterbitkanOleh, 'Belum Diserahkan', ''
  ]]);
  return { id: id, nomor: nomor };
}

function handleMarkSpDelivered_(p) {
  var spAll = readAll_(SHEET_NAMES.SP);
  var sp = spAll.find(function (x) { return String(x.id) === String(p.spId); });
  if (!sp) throw new Error('Catatan SP tidak ditemukan.');
  sp.statusPenyerahan = 'Sudah Diserahkan';
  sp.diserahkanAt = new Date().toISOString();
  updateRow_(SHEET_NAMES.SP, sp._row, sp);
  return sp;
}

function handleSubmitSppPayment_(p) {
  var tanggal = String(p.tanggal || '').trim();
  var hari = String(p.hari || '').trim();
  var bulan = String(p.bulan || '').trim();
  var tahun = String(p.tahun || '').trim();
  var jamBayar = String(p.jamBayar || '').trim();
  var proofDataUrl = String(p.proofDataUrl || '').trim();

  if (!tanggal || !hari || !bulan || !tahun || !jamBayar) {
    throw new Error('Tanggal, hari, bulan, tahun, dan jam bayar wajib diisi.');
  }
  if (!proofDataUrl) {
    throw new Error('Foto bukti pembayaran SPP wajib diupload.');
  }

  var id = 'SPP-' + String(Date.now()).slice(-6);
  var createdAt = new Date().toISOString();
  var proofUrl = saveProofToDrive_(proofDataUrl, p.proofName, 'SPP_' + p.userId + '_' + bulan + '_' + tahun);
  appendRows_(SHEET_NAMES.SPP, [[
    id, p.userId, tanggal, hari, bulan, tahun, jamBayar,
    p.proofName || 'bukti_spp.jpg', proofUrl, 'Menunggu', createdAt, '', ''
  ]]);
  return { id: id, status: 'Menunggu' };
}

function handleReviewSppPayment_(p) {
  var sppAll = readAll_(SHEET_NAMES.SPP);
  var item = sppAll.find(function (s) { return String(s.id) === String(p.paymentId); });
  if (!item) throw new Error('Data pembayaran SPP tidak ditemukan.');
  if (p.status !== 'Disetujui' && p.status !== 'Ditolak') {
    throw new Error('Status persetujuan SPP tidak valid.');
  }
  item.status = p.status;
  item.reviewedBy = p.reviewerId;
  item.reviewedAt = new Date().toISOString();
  updateRow_(SHEET_NAMES.SPP, item._row, item);
  return item;
}

function handleImportStudents_(p) {
  var list = Array.isArray(p.rows) ? p.rows : [];
  var users = readAll_(SHEET_NAMES.USERS);
  var existingIds = {};
  users.forEach(function (u) {
    existingIds[String(u.id).toUpperCase()] = true;
  });

  var added = 0;
  var skipped = 0;
  var toAppend = [];
  list.forEach(function (item) {
    var id = String(item.id || '').trim().toUpperCase();
    var name = String(item.name || '').trim();
    var kelas = String(item.kelas || '').trim() || 'Tokyo Class';
    var pin = String(item.pin || '').trim() || '123456';
    if (!id || !name || !/^\d{6}$/.test(pin) || existingIds[id]) {
      skipped++;
      return;
    }
    existingIds[id] = true;
    toAppend.push([id, name, 'siswa', false, pin, pin, true, true, '', kelas]);
    added++;
  });
  appendRows_(SHEET_NAMES.USERS, toAppend);
  return { added: added, skipped: skipped };
}
