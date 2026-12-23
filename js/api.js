/**
 * Lapisan akses data (semua fungsi async, disimpan di localStorage).
 * Dirancang agar mudah diganti dengan pemanggilan Google Apps Script di tahap berikutnya.
 */
(function (global) {
  'use strict';

  var DB_KEY = 'ats_prod_db_v1';
  var SESSION_KEY = 'ats_prod_session_v1';
  var DEVICE_KEY = 'ats_demo_device_id_v1';
  var GAS_URL_KEY = 'ats_gas_webapp_url_v1';

  function getBackendUrl() {
    var saved = localStorage.getItem(GAS_URL_KEY);
    if (saved && saved.trim()) return saved.trim();
    if (global.ATS_CONFIG && global.ATS_CONFIG.GAS_WEBAPP_URL) {
      return String(global.ATS_CONFIG.GAS_WEBAPP_URL).trim();
    }
    return '';
  }

  async function callRemote(action, payload) {
    var url = getBackendUrl();
    if (!url) throw new Error('URL Backend Google Apps Script belum diatur.');

    var maxAttempts = action === 'submitStudentAttendance' || action === 'teacherCheckInOut' ? 3 : 2;
    var lastErr = null;
    for (var attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        var res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({ action: action, payload: payload || {} })
        });
        if (!res.ok) {
          throw new Error('Gagal menghubungi server (' + res.status + ').');
        }
        var json = await res.json();
        if (!json || !json.ok) {
          var serverErr = (json && json.error) || 'Terjadi kesalahan pada backend.';
          // Jangan retry jika error validasi bisnis
          if (serverErr.indexOf('Lock') === -1 && serverErr.indexOf('sibuk') === -1) {
            throw new Error(serverErr);
          }
          lastErr = new Error(serverErr);
        } else {
          return json.data;
        }
      } catch (err) {
        lastErr = err;
        var msg = String(err && err.message ? err.message : '');
        var isTransient =
          msg.indexOf('Failed to fetch') !== -1 ||
          msg.indexOf('NetworkError') !== -1 ||
          msg.indexOf('Lock') !== -1 ||
          msg.indexOf('429') !== -1 ||
          msg.indexOf('503') !== -1;
        if (!isTransient || attempt === maxAttempts) {
          throw err;
        }
      }
      await new Promise(function (r) {
        setTimeout(r, 500 + Math.round(Math.random() * 600));
      });
    }
    throw lastErr || new Error('Gagal menghubungi server.');
  }

  function getDeviceId() {
    var devId = localStorage.getItem(DEVICE_KEY);
    if (!devId) {
      devId = 'HP-' + Math.random().toString(36).substring(2, 8).toUpperCase();
      localStorage.setItem(DEVICE_KEY, devId);
    }
    return devId;
  }

  function loadDb() {
    var raw = localStorage.getItem(DB_KEY);
    if (!raw) {
      var initial = global.ATS_DATA.buildInitialData();
      localStorage.setItem(DB_KEY, JSON.stringify(initial));
      return initial;
    }
    try {
      var parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.users)) {
        var changed = false;
        if (!Array.isArray(parsed.spList)) {
          parsed.spList = [];
          changed = true;
        }
        if (!Array.isArray(parsed.sppPayments)) {
          parsed.sppPayments = [];
          changed = true;
        }
        if (!Array.isArray(parsed.programs) || !parsed.programs.length) {
          parsed.programs = ['Tokyo Class'];
          changed = true;
        }
        if (parsed.settings) {
          if (parsed.settings.batasAlpa == null) {
            parsed.settings.batasAlpa = 2;
            changed = true;
          }
          if (parsed.settings.batasIzin == null) {
            parsed.settings.batasIzin = 3;
            changed = true;
          }
          if (!Array.isArray(parsed.settings.hariBelajar)) {
            parsed.settings.hariBelajar = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat'];
            changed = true;
          }
        }
        if (changed) {
          localStorage.setItem(DB_KEY, JSON.stringify(parsed));
        }
      }
      return parsed;
    } catch (e) {
      var reset = global.ATS_DATA.buildInitialData();
      localStorage.setItem(DB_KEY, JSON.stringify(reset));
      return reset;
    }
  }

  function saveDb(db) {
    localStorage.setItem(DB_KEY, JSON.stringify(db));
  }

  function sanitizeUser(user) {
    if (!user) return null;
    return {
      id: user.id,
      name: user.name,
      role: user.role,
      canAdmin: Boolean(user.canAdmin),
      mustChangePin: Boolean(user.mustChangePin),
      active: Boolean(user.active),
      boundDeviceId: user.boundDeviceId || null,
      kelas: user.kelas || ''
    };
  }

  var api = {
    async init() {
      loadDb();
      getDeviceId();
      return true;
    },

    async resetDemoData(targetDate) {
      var db = loadDb();
      var d = String(targetDate || '').trim();
      if (d) {
        db.sessions = db.sessions.filter(function (s) { return s.date !== d; });
        db.attendance = db.attendance.filter(function (a) { return a.date !== d; });
        db.leaveRequests = db.leaveRequests.filter(function (lr) { return lr.date !== d; });
        db.correctionLogs = db.correctionLogs.filter(function (c) { return c.date !== d; });
        if (db.activeSession && db.activeSession.date === d) {
          db.activeSession = null;
          db.qrToken = null;
        }
      } else {
        db.sessions = [];
        db.attendance = [];
        db.leaveRequests = [];
        db.correctionLogs = [];
        db.spList = [];
        db.sppPayments = [];
        db.activeSession = null;
        db.qrToken = null;
      }
      saveDb(db);
      return true;
    },

    async getDeviceId() {
      return getDeviceId();
    },

    async getCurrentSession() {
      var raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      try {
        var session = JSON.parse(raw);
        if (getBackendUrl() && session.user) {
          return {
            user: sanitizeUser(session.user),
            activeViewRole: session.activeViewRole || session.user.role
          };
        }
        var db = loadDb();
        var user = db.users.find(function (u) {
          return u.id === session.userId;
        });
        if (!user || !user.active) {
          localStorage.removeItem(SESSION_KEY);
          return null;
        }
        return {
          user: sanitizeUser(user),
          activeViewRole: session.activeViewRole || user.role
        };
      } catch (e) {
        localStorage.removeItem(SESSION_KEY);
        return null;
      }
    },

    async setActiveViewRole(viewRole) {
      var raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      var session = JSON.parse(raw);
      var db = loadDb();
      var user = db.users.find(function (u) {
        return u.id === session.userId;
      });
      if (!user) return null;
      if (viewRole === 'admin' && !user.canAdmin) {
        throw new Error('Akun ini tidak memiliki akses Admin.');
      }
      session.activeViewRole = viewRole;
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
      return {
        user: sanitizeUser(user),
        activeViewRole: viewRole
      };
    },

    async login(idInput, pinInput) {
      var id = String(idInput || '').trim().toUpperCase();
      var pin = String(pinInput || '').trim();

      if (!id || !pin) {
        throw new Error('ID dan PIN wajib diisi.');
      }

      var db = loadDb();
      var user = db.users.find(function (u) {
        return u.id.toUpperCase() === id;
      });

      if (!user) {
        throw new Error('ID tidak ditemukan. Periksa kembali ID Anda.');
      }

      if (!user.active) {
        throw new Error('Akun Anda sedang dinonaktifkan. Hubungi Admin.');
      }

      if (user.pin !== pin) {
        throw new Error('PIN salah. Silakan coba lagi.');
      }

      // L4: Simulasi ikat HP saat login pertama untuk siswa
      var currentDeviceId = getDeviceId();
      if (user.role === 'siswa') {
        if (!user.boundDeviceId) {
          user.boundDeviceId = currentDeviceId;
          saveDb(db);
        } else if (user.boundDeviceId !== currentDeviceId) {
          throw new Error(
            'Akun ini terikat ke perangkat lain (' +
              user.boundDeviceId +
              '). Minta Admin untuk reset ikatan HP.'
          );
        }
      }

      var sessionData = {
        userId: user.id,
        activeViewRole: user.role
      };
      localStorage.setItem(SESSION_KEY, JSON.stringify(sessionData));

      return {
        user: sanitizeUser(user),
        activeViewRole: user.role
      };
    },

    async logout() {
      localStorage.removeItem(SESSION_KEY);
      return true;
    },

    async changePin(userId, oldPin, newPin) {
      var db = loadDb();
      var user = db.users.find(function (u) {
        return u.id === userId;
      });
      if (!user) {
        throw new Error('Akun tidak ditemukan.');
      }

      if (String(oldPin || '').trim() !== user.pin) {
        throw new Error('PIN lama tidak sesuai.');
      }

      var cleanNew = String(newPin || '').trim();
      if (!/^\d{6}$/.test(cleanNew)) {
        throw new Error('PIN baru harus terdiri dari tepat 6 angka.');
      }

      if (cleanNew === user.pin) {
        throw new Error('PIN baru harus berbeda dari PIN sebelumnya.');
      }

      if (user.initialPin && cleanNew === user.initialPin) {
        throw new Error('PIN baru tidak boleh sama dengan PIN awal.');
      }

      user.pin = cleanNew;
      user.mustChangePin = false;
      saveDb(db);

      return sanitizeUser(user);
    },

    async getSettings() {
      var db = loadDb();
      return Object.assign({}, db.settings);
    },

    calculateDistanceMeter(lat1, lng1, lat2, lng2) {
      var R = 6371000;
      var toRad = function (deg) {
        return (deg * Math.PI) / 180;
      };
      var dLat = toRad(lat2 - lat1);
      var dLng = toRad(lng2 - lng1);
      var a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRad(lat1)) *
          Math.cos(toRad(lat2)) *
          Math.sin(dLng / 2) *
          Math.sin(dLng / 2);
      var c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      return Math.round(R * c);
    },

    async getStudentDashboardData(userId) {
      var db = loadDb();
      var todayDate = global.ATS_DATA.formatDateISO(new Date());
      var monthPrefix = todayDate.slice(0, 7);

      var todaySession = null;
      if (db.activeSession && db.activeSession.date === todayDate) {
        todaySession = db.activeSession;
      } else {
        todaySession =
          db.sessions.find(function (s) {
            return s.date === todayDate;
          }) || null;
      }

      var userHistory = db.attendance
        .filter(function (a) {
          return a.userId === userId;
        })
        .sort(function (a, b) {
          return a.date < b.date ? 1 : a.date > b.date ? -1 : 0;
        });

      var todayRecord =
        userHistory.find(function (a) {
          return a.date === todayDate;
        }) || null;

      var monthRecords = userHistory.filter(function (a) {
        return a.date && a.date.indexOf(monthPrefix) === 0;
      });

      var counts = {
        Hadir: 0,
        Terlambat: 0,
        Izin: 0,
        Sakit: 0,
        Alpa: 0
      };
      monthRecords.forEach(function (r) {
        if (counts.hasOwnProperty(r.status)) {
          counts[r.status]++;
        }
      });

      var batasAlpa = Number(db.settings.batasAlpa != null ? db.settings.batasAlpa : 2);
      var batasIzin = Number(db.settings.batasIzin != null ? db.settings.batasIzin : 3);
      var alpaState = counts.Alpa > batasAlpa ? 'exceeded' : counts.Alpa === batasAlpa ? 'warning' : 'normal';
      var izinState = counts.Izin > batasIzin ? 'exceeded' : counts.Izin === batasIzin ? 'warning' : 'normal';

      var leaveRequests = db.leaveRequests
        .filter(function (lr) {
          return lr.userId === userId;
        })
        .sort(function (a, b) {
          return a.createdAt < b.createdAt ? 1 : -1;
        });

      var studentSps = (db.spList || [])
        .filter(function (sp) {
          return sp.userId === userId;
        })
        .sort(function (a, b) {
          return a.tanggal < b.tanggal ? 1 : -1;
        });

      var studentSpps = (db.sppPayments || [])
        .filter(function (spp) {
          return spp.userId === userId;
        })
        .sort(function (a, b) {
          return a.createdAt < b.createdAt ? 1 : -1;
        });

      return {
        settings: Object.assign({}, db.settings),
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
        leaveRequests: leaveRequests,
        spList: studentSps,
        sppPayments: studentSpps,
        deviceId: getDeviceId()
      };
    },

    async submitStudentAttendance(payload) {
      var db = loadDb();
      var user = db.users.find(function (u) {
        return u.id === payload.userId;
      });
      if (!user || !user.active) {
        throw new Error('Akun tidak aktif atau tidak ditemukan.');
      }

      var todayDate = global.ATS_DATA.formatDateISO(new Date());
      var now = new Date();
      var timeStr =
        String(now.getHours()).padStart(2, '0') +
        ':' +
        String(now.getMinutes()).padStart(2, '0');
      var settings = db.settings;
      var demo = payload.demoOutcome || '';

      // Mode Demo: skenario gagal yang dipaksakan
      if (demo === 'di_luar_lokasi') {
        var outDist = Number(settings.radiusMeter || 100) + 145;
        throw new Error(
          '[Mode Demo] Di luar lokasi sekolah. Jarak Anda ' +
            outDist +
            ' m (maksimal ' +
            settings.radiusMeter +
            ' m).'
        );
      }

      if (demo === 'qr_kedaluwarsa') {
        throw new Error(
          '[Mode Demo] Kode QR sudah kedaluwarsa (lebih dari 30 detik). Pindai QR terbaru di layar Guru.'
        );
      }

      if (demo === 'sudah_absen') {
        throw new Error(
          '[Mode Demo] Anda sudah melakukan Absen Masuk pada sesi hari ini.'
        );
      }

      // Mode Demo berhasil / terlambat: pastikan ada sesi terbuka untuk hari ini
      if (demo === 'berhasil' || demo === 'terlambat') {
        if (!db.activeSession || db.activeSession.date !== todayDate || db.activeSession.status !== 'open') {
          db.activeSession = {
            id: 'SES-' + todayDate,
            date: todayDate,
            openedBy: 'G001',
            openedAt: todayDate + 'T07:45:00',
            closedAt: null,
            status: 'open'
          };
        }
      }

      // Validasi sesi terbuka
      if (
        !db.activeSession ||
        db.activeSession.date !== todayDate ||
        db.activeSession.status !== 'open'
      ) {
        throw new Error('Sesi absensi hari ini belum dibuka oleh Guru.');
      }

      // Validasi HP terikat (L4)
      var currentDeviceId = getDeviceId();
      if (user.boundDeviceId && user.boundDeviceId !== currentDeviceId) {
        throw new Error(
          'Perangkat tidak cocok dengan HP terikat (' + user.boundDeviceId + ').'
        );
      }

      // Validasi QR & Lokasi untuk absensi non-demo
      var distanceMeter = 18;
      var outOfRange = false;
      if (!demo) {
        if (!payload.qrPayload) {
          throw new Error('Silakan pindai QR terlebih dahulu (atau gunakan Simulasi pindai QR).');
        }
        if (payload.qrPayload !== 'SIMULASI_QR_VALID') {
          if (
            !db.qrToken ||
            db.qrToken.code !== payload.qrPayload ||
            Date.now() > db.qrToken.expiresAt
          ) {
            throw new Error(
              'QR tidak valid atau sudah kedaluwarsa. Pindai QR terbaru di layar Guru.'
            );
          }
        }
      }

      var existingIdx = db.attendance.findIndex(function (a) {
        return a.userId === user.id && a.date === todayDate;
      });

      if (payload.action === 'masuk') {
        if (existingIdx !== -1 && db.attendance[existingIdx].checkInTime && !demo) {
          throw new Error('Anda sudah melakukan Absen Masuk pada sesi ini.');
        }

        var status = 'Hadir';
        var recordedTime = timeStr;
        var noteText = demo ? 'Dicatat via Mode Demo (' + demo + ')' : '';
        if (demo === 'terlambat') {
          status = 'Terlambat';
          recordedTime = '08:25';
        } else if (demo === 'berhasil') {
          status = 'Hadir';
          recordedTime = '07:55';
        } else if (outOfRange) {
          status = 'Alpa';
          noteText = 'Di luar jangkauan (' + distanceMeter + ' m > ' + settings.radiusMeter + ' m)';
        } else if (timeStr > settings.batasTerlambat) {
          status = 'Terlambat';
        }

        var record = {
          id: 'ATT-' + todayDate + '-' + user.id,
          sessionId: db.activeSession.id,
          date: todayDate,
          userId: user.id,
          status: status,
          checkInTime: recordedTime,
          checkOutTime: existingIdx !== -1 ? db.attendance[existingIdx].checkOutTime : null,
          distanceMeter: distanceMeter,
          note: noteText
        };

        if (existingIdx !== -1) {
          db.attendance[existingIdx] = record;
        } else {
          db.attendance.push(record);
        }
        saveDb(db);
        return {
          message: 'Absen Masuk berhasil (' + status + ') pada pukul ' + recordedTime + '.',
          record: record,
          distanceMeter: 0,
          outOfRange: false
        };
      }

      if (payload.action === 'pulang') {
        if (existingIdx === -1 || !db.attendance[existingIdx].checkInTime) {
          throw new Error('Absen Pulang hanya bisa dilakukan setelah Absen Masuk.');
        }
        if (db.attendance[existingIdx].checkOutTime && !demo) {
          throw new Error('Anda sudah melakukan Absen Pulang pada sesi ini.');
        }
        db.attendance[existingIdx].checkOutTime = demo === 'berhasil' ? '16:05' : timeStr;
        saveDb(db);
        return {
          message: 'Absen Pulang berhasil dicatat pada ' + db.attendance[existingIdx].checkOutTime + '.',
          record: db.attendance[existingIdx],
          distanceMeter: distanceMeter
        };
      }

      throw new Error('Aksi absensi tidak dikenal.');
    },

    async submitLeaveRequest(payload) {
      var db = loadDb();
      var date = String(payload.date || '').trim();
      var type = payload.type === 'Sakit' ? 'Sakit' : 'Izin';
      var reason = String(payload.reason || '').trim();

      if (!date) {
        throw new Error('Tanggal izin/sakit wajib diisi.');
      }
      if (!reason) {
        throw new Error('Alasan wajib diisi.');
      }

      var newReq = {
        id: 'IZN-' + Date.now().toString().slice(-6),
        userId: payload.userId,
        date: date,
        type: type,
        reason: reason,
        proofName: payload.proofName || '',
        proofDataUrl: payload.proofDataUrl || '',
        status: 'Menunggu',
        createdAt: new Date().toISOString(),
        reviewedBy: null,
        reviewedAt: null
      };

      db.leaveRequests.unshift(newReq);

      var attIdx = db.attendance.findIndex(function (a) {
        return a.userId === payload.userId && a.date === date;
      });
      if (attIdx === -1) {
        db.attendance.push({
          id: 'ATT-' + date + '-' + payload.userId,
          sessionId: 'SES-' + date,
          date: date,
          userId: payload.userId,
          status: 'Menunggu Persetujuan',
          checkInTime: null,
          checkOutTime: null,
          distanceMeter: null,
          note: 'Menunggu persetujuan admin (' + type + '): ' + reason
        });
      } else if (db.attendance[attIdx].status === 'Alpa') {
        db.attendance[attIdx].status = 'Menunggu Persetujuan';
        db.attendance[attIdx].note = 'Menunggu persetujuan admin (' + type + '): ' + reason;
      }

      saveDb(db);
      return newReq;
    },

    async submitSppPayment(payload) {
      var db = loadDb();
      db.sppPayments = db.sppPayments || [];
      var tanggal = String(payload.tanggal || '').trim();
      var hari = String(payload.hari || '').trim();
      var bulan = String(payload.bulan || '').trim();
      var tahun = String(payload.tahun || '').trim();
      var jamBayar = String(payload.jamBayar || '').trim();
      var proofDataUrl = String(payload.proofDataUrl || '').trim();

      if (!tanggal || !hari || !bulan || !tahun || !jamBayar) {
        throw new Error('Tanggal, hari, bulan, tahun, dan jam bayar wajib diisi.');
      }
      if (!proofDataUrl) {
        throw new Error('Foto bukti pembayaran SPP wajib diupload.');
      }

      var newSpp = {
        id: 'SPP-' + Date.now().toString().slice(-6),
        userId: payload.userId,
        tanggal: tanggal,
        hari: hari,
        bulan: bulan,
        tahun: tahun,
        jamBayar: jamBayar,
        proofName: payload.proofName || 'bukti_spp.jpg',
        proofDataUrl: proofDataUrl,
        status: 'Menunggu',
        createdAt: new Date().toISOString(),
        reviewedBy: null,
        reviewedAt: null
      };

      db.sppPayments.unshift(newSpp);
      saveDb(db);
      return newSpp;
    },

    async reviewSppPayment(payload) {
      var db = loadDb();
      db.sppPayments = db.sppPayments || [];
      var item = db.sppPayments.find(function (s) {
        return s.id === payload.paymentId;
      });
      if (!item) throw new Error('Data pembayaran SPP tidak ditemukan.');
      if (payload.status !== 'Disetujui' && payload.status !== 'Ditolak') {
        throw new Error('Status persetujuan SPP tidak valid.');
      }
      item.status = payload.status;
      item.reviewedBy = payload.reviewerId;
      item.reviewedAt = new Date().toISOString();
      saveDb(db);
      return item;
    },

    async getTeacherDashboardData(teacherId) {
      var db = loadDb();
      var todayDate = global.ATS_DATA.formatDateISO(new Date());

      var todaySession = null;
      if (db.activeSession && db.activeSession.date === todayDate) {
        todaySession = db.activeSession;
      } else {
        todaySession =
          db.sessions.find(function (s) {
            return s.date === todayDate;
          }) || null;
      }

      var teacherRecord =
        db.attendance.find(function (a) {
          return a.userId === teacherId && a.date === todayDate;
        }) || null;

      var students = db.users
        .filter(function (u) {
          return u.role === 'siswa' && u.active;
        })
        .map(function (s) {
          var att =
            db.attendance.find(function (a) {
              return a.userId === s.id && a.date === todayDate;
            }) || null;
          return {
            id: s.id,
            name: s.name,
            kelas: s.kelas,
            attendance: att
          };
        });

      var sessionHistory = db.sessions
        .slice()
        .sort(function (a, b) {
          return a.date < b.date ? 1 : -1;
        })
        .map(function (ses) {
          var recs = db.attendance.filter(function (a) {
            return a.date === ses.date && a.userId !== teacherId;
          });
          var summary = { Hadir: 0, Terlambat: 0, Izin: 0, Sakit: 0, Alpa: 0 };
          recs.forEach(function (r) {
            if (summary.hasOwnProperty(r.status)) summary[r.status]++;
          });
          return Object.assign({}, ses, { summary: summary });
        });

      return {
        settings: Object.assign({}, db.settings),
        todayDate: todayDate,
        todaySession: todaySession,
        teacherRecord: teacherRecord,
        students: students,
        sessionHistory: sessionHistory,
        qrToken: db.qrToken || null
      };
    },

    async teacherCheckInOut(payload) {
      var db = loadDb();
      var todayDate = global.ATS_DATA.formatDateISO(new Date());
      var now = new Date();
      var timeStr =
        String(now.getHours()).padStart(2, '0') +
        ':' +
        String(now.getMinutes()).padStart(2, '0');
      var settings = db.settings;
      var dist = 0;

      var idx = db.attendance.findIndex(function (a) {
        return a.userId === payload.teacherId && a.date === todayDate;
      });

      if (payload.action === 'masuk') {
        if (idx !== -1 && db.attendance[idx].checkInTime) {
          throw new Error('Anda sudah Absen Masuk hari ini.');
        }
        var status = timeStr > settings.batasTerlambat ? 'Terlambat' : 'Hadir';
        var rec = {
          id: 'ATT-' + todayDate + '-' + payload.teacherId,
          sessionId: db.activeSession ? db.activeSession.id : 'SES-' + todayDate,
          date: todayDate,
          userId: payload.teacherId,
          status: status,
          checkInTime: timeStr,
          checkOutTime: null,
          distanceMeter: dist,
          note: ''
        };
        if (idx !== -1) db.attendance[idx] = rec;
        else db.attendance.push(rec);
        saveDb(db);
        return {
          message: 'Absen Masuk guru tercatat (' + status + ') pukul ' + timeStr + '.',
          record: rec
        };
      }

      if (payload.action === 'pulang') {
        if (idx === -1 || !db.attendance[idx].checkInTime) {
          throw new Error('Absen Pulang hanya bisa setelah Absen Masuk.');
        }
        if (db.attendance[idx].checkOutTime) {
          throw new Error('Anda sudah Absen Pulang hari ini.');
        }
        db.attendance[idx].checkOutTime = timeStr;
        saveDb(db);
        return {
          message: 'Absen Pulang guru tercatat pukul ' + timeStr + '.',
          record: db.attendance[idx]
        };
      }

      throw new Error('Aksi tidak valid.');
    },

    async openSession(teacherId) {
      var db = loadDb();
      var todayDate = global.ATS_DATA.formatDateISO(new Date());
      var existingClosed = db.sessions.find(function (s) {
        return s.date === todayDate && s.status === 'closed';
      });
      if (existingClosed) {
        throw new Error('Sesi hari ini sudah ditutup dan tidak dapat dibuka ulang.');
      }
      if (db.activeSession && db.activeSession.date === todayDate && db.activeSession.status === 'open') {
        return db.activeSession;
      }

      var newSession = {
        id: 'SES-' + todayDate,
        date: todayDate,
        openedBy: teacherId,
        openedAt: new Date().toISOString(),
        closedAt: null,
        status: 'open'
      };
      db.activeSession = newSession;
      db.qrToken = {
        code: 'ATS-' + todayDate + '-' + Math.random().toString(36).substring(2, 8).toUpperCase(),
        expiresAt: Date.now() + 30000
      };
      saveDb(db);
      return newSession;
    },

    async rotateQrToken(teacherId) {
      var db = loadDb();
      var todayDate = global.ATS_DATA.formatDateISO(new Date());
      if (!db.activeSession || db.activeSession.date !== todayDate || db.activeSession.status !== 'open') {
        throw new Error('Buka sesi terlebih dahulu sebelum menampilkan QR.');
      }
      var token = {
        code: 'ATS-' + todayDate + '-' + Math.random().toString(36).substring(2, 8).toUpperCase(),
        expiresAt: Date.now() + 30000
      };
      db.qrToken = token;
      saveDb(db);
      return token;
    },

    async correctStudentStatus(payload) {
      var db = loadDb();
      var reason = String(payload.reason || '').trim();
      if (!reason) {
        throw new Error('Alasan koreksi wajib diisi.');
      }
      var allowed = ['Hadir', 'Terlambat', 'Izin', 'Sakit', 'Alpa'];
      if (allowed.indexOf(payload.newStatus) === -1) {
        throw new Error('Status tidak valid.');
      }

      var teacher = db.users.find(function (u) {
        return u.id === payload.teacherId;
      });

      var idx = db.attendance.findIndex(function (a) {
        return a.userId === payload.studentId && a.date === payload.date;
      });

      var oldStatus = idx !== -1 ? db.attendance[idx].status : 'Belum Absen';
      if (idx !== -1) {
        db.attendance[idx].status = payload.newStatus;
        db.attendance[idx].note = 'Koreksi: ' + reason;
      } else {
        db.attendance.push({
          id: 'ATT-' + payload.date + '-' + payload.studentId,
          sessionId: 'SES-' + payload.date,
          date: payload.date,
          userId: payload.studentId,
          status: payload.newStatus,
          checkInTime: null,
          checkOutTime: null,
          distanceMeter: null,
          note: 'Koreksi: ' + reason
        });
      }

      db.correctionLogs.unshift({
        id: 'COR-' + Date.now().toString().slice(-6),
        changedBy: teacher ? teacher.name + ' (' + teacher.id + ')' : payload.teacherId,
        changedAt: new Date().toISOString(),
        studentId: payload.studentId,
        date: payload.date,
        oldValue: oldStatus,
        newValue: payload.newStatus,
        reason: reason
      });

      saveDb(db);
      return true;
    },

    async closeSession(teacherId) {
      var db = loadDb();
      var todayDate = global.ATS_DATA.formatDateISO(new Date());
      if (!db.activeSession || db.activeSession.date !== todayDate || db.activeSession.status !== 'open') {
        throw new Error('Tidak ada sesi aktif yang bisa ditutup.');
      }

      var activeStudents = db.users.filter(function (u) {
        return u.role === 'siswa' && u.active;
      });

      var alpaCount = 0;
      var existingAlpaCount = 0;
      activeStudents.forEach(function (stu) {
        var existingAtt = db.attendance.find(function (a) {
          return a.userId === stu.id && a.date === todayDate;
        });
        if (existingAtt) {
          if (existingAtt.status === 'Alpa') existingAlpaCount++;
        } else {
          var approvedLeave = db.leaveRequests.find(function (lr) {
            return lr.userId === stu.id && lr.date === todayDate && lr.status === 'Disetujui';
          });
          var pendingLeave = !approvedLeave
            ? db.leaveRequests.find(function (lr) {
                return lr.userId === stu.id && lr.date === todayDate && lr.status === 'Menunggu';
              })
            : null;
          var finalStatus = approvedLeave ? approvedLeave.type : (pendingLeave ? 'Menunggu Persetujuan' : 'Alpa');
          if (finalStatus === 'Alpa') alpaCount++;
          db.attendance.push({
            id: 'ATT-' + todayDate + '-' + stu.id,
            sessionId: db.activeSession.id,
            date: todayDate,
            userId: stu.id,
            status: finalStatus,
            checkInTime: null,
            checkOutTime: null,
            distanceMeter: null,
            note: approvedLeave
              ? 'Otomatis dari izin disetujui'
              : (pendingLeave ? 'Menunggu persetujuan admin (' + pendingLeave.type + '): ' + pendingLeave.reason : 'Otomatis Alpa saat tutup sesi')
          });
        }
      });

      var closedSession = Object.assign({}, db.activeSession, {
        status: 'closed',
        closedAt: new Date().toISOString(),
        closedBy: teacherId
      });

      db.sessions = db.sessions.filter(function (s) {
        return s.id !== closedSession.id;
      });
      db.sessions.push(closedSession);
      db.activeSession = null;
      db.qrToken = null;
      saveDb(db);

      return {
        session: closedSession,
        alpaCount: alpaCount,
        existingAlpaCount: existingAlpaCount,
        totalAlpaCount: alpaCount + existingAlpaCount
      };
    },

    async getAdminDashboardData() {
      var db = loadDb();
      var todayDate = global.ATS_DATA.formatDateISO(new Date());

      var todaySession = null;
      if (db.activeSession && db.activeSession.date === todayDate) {
        todaySession = db.activeSession;
      } else {
        todaySession =
          db.sessions.find(function (s) {
            return s.date === todayDate;
          }) || null;
      }

      var activeStudents = db.users.filter(function (u) {
        return u.role === 'siswa' && u.active;
      });

      var todayRecords = db.attendance.filter(function (a) {
        return a.date === todayDate;
      });

      var counts = { Hadir: 0, Terlambat: 0, Izin: 0, Sakit: 0, Alpa: 0 };
      activeStudents.forEach(function (stu) {
        var rec = todayRecords.find(function (r) {
          return r.userId === stu.id;
        });
        if (rec && counts.hasOwnProperty(rec.status)) {
          counts[rec.status]++;
        }
      });

      var pendingLeavesCount = db.leaveRequests.filter(function (lr) {
        return lr.status === 'Menunggu';
      }).length;

      var users = db.users.map(function (u) {
        var su = sanitizeUser(u);
        su.pin = u.pin ? String(u.pin) : '';
        return su;
      });
      var userMap = {};
      db.users.forEach(function (u) {
        userMap[u.id] = u;
      });

      var attendanceList = db.attendance
        .slice()
        .sort(function (a, b) {
          return a.date < b.date ? 1 : a.date > b.date ? -1 : 0;
        })
        .map(function (a) {
          var u = userMap[a.userId];
          return Object.assign({}, a, {
            userName: u ? u.name : a.userId,
            userRole: u ? u.role : '-'
          });
        });

      var leaveRequests = db.leaveRequests
        .slice()
        .sort(function (a, b) {
          return a.createdAt < b.createdAt ? 1 : -1;
        })
        .map(function (lr) {
          var u = userMap[lr.userId];
          return Object.assign({}, lr, {
            userName: u ? u.name : lr.userId,
            userKelas: u ? u.kelas : ''
          });
        });

      var currentMonth = todayDate.slice(0, 7);
      var batasAlpa = Number(db.settings.batasAlpa != null ? db.settings.batasAlpa : 2);
      var batasIzin = Number(db.settings.batasIzin != null ? db.settings.batasIzin : 3);
      var allSp = db.spList || [];

      var limitAlerts = [];
      var needSpList = [];

      activeStudents.forEach(function (stu) {
        var recs = db.attendance.filter(function (a) {
          return a.userId === stu.id && a.date && a.date.indexOf(currentMonth) === 0;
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
            id: stu.id,
            name: stu.name,
            kelas: stu.kelas,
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
            return sp.userId === stu.id && sp.bulan === currentMonth;
          });
          if (!alreadyHasSp) {
            var reasons = [];
            if (alpaState === 'exceeded') {
              reasons.push('Alpa melebihi batas bulanan (' + alpaCount + ' dari ' + batasAlpa + ')');
            }
            if (izinState === 'exceeded') {
              reasons.push('Izin melebihi batas bulanan (' + izinCount + ' dari ' + batasIzin + ')');
            }
            needSpList.push({
              id: stu.id,
              name: stu.name,
              kelas: stu.kelas,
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
          return a.tanggal < b.tanggal ? 1 : -1;
        })
        .map(function (sp) {
          var u = userMap[sp.userId];
          return Object.assign({}, sp, {
            userName: u ? u.name : sp.userId,
            userKelas: u ? u.kelas : ''
          });
        });

      var sppPayments = (db.sppPayments || [])
        .slice()
        .sort(function (a, b) {
          return a.createdAt < b.createdAt ? 1 : -1;
        })
        .map(function (spp) {
          var u = userMap[spp.userId];
          return Object.assign({}, spp, {
            userName: u ? u.name : spp.userId,
            userKelas: u ? u.kelas : ''
          });
        });

      var pendingSppCount = sppPayments.filter(function (spp) {
        return spp.status === 'Menunggu';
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
        programs: (db.programs || ['Tokyo Class']).slice(),
        users: users,
        attendanceList: attendanceList,
        leaveRequests: leaveRequests,
        correctionLogs: db.correctionLogs.slice(),
        settings: Object.assign({}, db.settings)
      };
    },

    async createUser(payload) {
      var db = loadDb();
      var id = String(payload.id || '').trim().toUpperCase();
      var name = String(payload.name || '').trim();
      var role = payload.role === 'guru' ? 'guru' : payload.role === 'admin' ? 'admin' : 'siswa';
      var kelas = String(payload.kelas || '').trim();
      var pin = String(payload.pin || '').trim() || (role === 'siswa' ? '123456' : '654321');

      if (!id || !name) {
        throw new Error('ID dan Nama wajib diisi.');
      }
      if (!/^\d{6}$/.test(pin)) {
        throw new Error('PIN awal harus terdiri dari 6 angka.');
      }
      if (
        db.users.some(function (u) {
          return u.id.toUpperCase() === id;
        })
      ) {
        throw new Error('ID ' + id + ' sudah terdaftar.');
      }

      var newUser = {
        id: id,
        name: name,
        role: role,
        canAdmin: role === 'admin',
        pin: pin,
        initialPin: pin,
        mustChangePin: role !== 'admin',
        active: true,
        boundDeviceId: null,
        kelas: kelas || (role === 'siswa' ? 'XII Perhotelan A' : 'Pengampu')
      };

      db.users.push(newUser);
      saveDb(db);
      return sanitizeUser(newUser);
    },

    async importStudents(rows) {
      var db = loadDb();
      var list = Array.isArray(rows) ? rows : [];
      var existingIds = {};
      db.users.forEach(function (u) {
        existingIds[u.id.toUpperCase()] = true;
      });

      var added = 0;
      var skipped = 0;
      list.forEach(function (item) {
        var id = String(item.id || '').trim().toUpperCase();
        var name = String(item.name || '').trim();
        var kelas = String(item.kelas || '').trim() || 'XII Perhotelan A';
        var pin = String(item.pin || '').trim() || '123456';
        if (!id || !name || !/^\d{6}$/.test(pin) || existingIds[id]) {
          skipped++;
          return;
        }
        existingIds[id] = true;
        db.users.push({
          id: id,
          name: name,
          role: 'siswa',
          canAdmin: false,
          pin: pin,
          initialPin: pin,
          mustChangePin: true,
          active: true,
          boundDeviceId: null,
          kelas: kelas
        });
        added++;
      });

      if (added > 0) saveDb(db);
      return { added: added, skipped: skipped };
    },

    async updateUser(payload) {
      var db = loadDb();
      var user = db.users.find(function (u) {
        return u.id === payload.id;
      });
      if (!user) {
        throw new Error('Pengguna tidak ditemukan.');
      }
      if (payload.name !== undefined) {
        var cleanName = String(payload.name).trim();
        if (!cleanName) throw new Error('Nama tidak boleh kosong.');
        user.name = cleanName;
      }
      if (payload.kelas !== undefined) {
        user.kelas = String(payload.kelas).trim();
      }
      if (payload.role !== undefined && ['siswa', 'guru', 'admin'].indexOf(payload.role) !== -1) {
        user.role = payload.role;
        user.canAdmin = payload.role === 'admin';
      }
      if (typeof payload.active === 'boolean') {
        user.active = payload.active;
      }
      saveDb(db);
      return sanitizeUser(user);
    },

    async resetUserPin(userId) {
      var db = loadDb();
      var user = db.users.find(function (u) {
        return u.id === userId;
      });
      if (!user) throw new Error('Pengguna tidak ditemukan.');
      var defaultPin = user.role === 'siswa' ? '123456' : '654321';
      user.pin = defaultPin;
      user.initialPin = defaultPin;
      user.mustChangePin = user.role !== 'admin';
      saveDb(db);
      return defaultPin;
    },

    async resetUserDevice(userId) {
      var db = loadDb();
      var user = db.users.find(function (u) {
        return u.id === userId;
      });
      if (!user) throw new Error('Pengguna tidak ditemukan.');
      user.boundDeviceId = null;
      saveDb(db);
      return true;
    },

    async reviewLeaveRequest(payload) {
      var db = loadDb();
      var req = db.leaveRequests.find(function (lr) {
        return lr.id === payload.requestId;
      });
      if (!req) throw new Error('Pengajuan izin tidak ditemukan.');
      if (payload.status !== 'Disetujui' && payload.status !== 'Ditolak') {
        throw new Error('Status persetujuan tidak valid.');
      }

      req.status = payload.status;
      req.reviewedBy = payload.reviewerId;
      req.reviewedAt = new Date().toISOString();

      var idx = db.attendance.findIndex(function (a) {
        return a.userId === req.userId && a.date === req.date;
      });

      if (payload.status === 'Disetujui') {
        if (idx === -1) {
          db.attendance.push({
            id: 'ATT-' + req.date + '-' + req.userId,
            sessionId: 'SES-' + req.date,
            date: req.date,
            userId: req.userId,
            status: req.type,
            checkInTime: null,
            checkOutTime: null,
            distanceMeter: null,
            note: 'Izin disetujui: ' + req.reason
          });
        } else if (db.attendance[idx].status === 'Alpa' || db.attendance[idx].status === 'Menunggu Persetujuan') {
          db.attendance[idx].status = req.type;
          db.attendance[idx].note = 'Izin disetujui: ' + req.reason;
        }
      } else if (payload.status === 'Ditolak') {
        if (idx === -1) {
          db.attendance.push({
            id: 'ATT-' + req.date + '-' + req.userId,
            sessionId: 'SES-' + req.date,
            date: req.date,
            userId: req.userId,
            status: 'Alpa',
            checkInTime: null,
            checkOutTime: null,
            distanceMeter: null,
            note: 'Izin ditolak: ' + req.reason
          });
        } else if (
          db.attendance[idx].status === 'Menunggu Persetujuan' ||
          db.attendance[idx].status === 'Izin' ||
          db.attendance[idx].status === 'Sakit'
        ) {
          db.attendance[idx].status = 'Alpa';
          db.attendance[idx].note = 'Izin ditolak: ' + req.reason;
        }
      }

      saveDb(db);
      return req;
    },

    async getRecap(filters) {
      var db = loadDb();
      var month = filters.month || global.ATS_DATA.formatDateISO(new Date()).slice(0, 7);
      var targetUserId = filters.userId || 'ALL';
      var limitFilter = filters.limitFilter || 'ALL';
      var batasAlpa = Number(db.settings.batasAlpa != null ? db.settings.batasAlpa : 2);
      var batasIzin = Number(db.settings.batasIzin != null ? db.settings.batasIzin : 3);

      var targetUsers = db.users.filter(function (u) {
        if (u.role !== 'siswa') return false;
        if (targetUserId !== 'ALL') return u.id === targetUserId;
        return true;
      });

      var rows = targetUsers
        .map(function (u) {
          var recs = db.attendance.filter(function (a) {
            return a.userId === u.id && a.date && a.date.indexOf(month) === 0;
          });
          var c = { Hadir: 0, Terlambat: 0, Izin: 0, Sakit: 0, Alpa: 0 };
          recs.forEach(function (r) {
            if (c.hasOwnProperty(r.status)) c[r.status]++;
          });
          var alpaState = c.Alpa > batasAlpa ? 'exceeded' : c.Alpa === batasAlpa ? 'warning' : 'normal';
          var izinState = c.Izin > batasIzin ? 'exceeded' : c.Izin === batasIzin ? 'warning' : 'normal';
          var monthSps = (db.spList || []).filter(function (sp) {
            return sp.userId === u.id && sp.bulan === month;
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
            id: u.id,
            name: u.name,
            kelas: u.kelas,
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

      return {
        month: month,
        batasAlpa: batasAlpa,
        batasIzin: batasIzin,
        rows: rows
      };
    },

    async addProgram(programName) {
      var db = loadDb();
      var clean = String(programName || '').trim();
      if (!clean) throw new Error('Nama program wajib diisi.');
      db.programs = db.programs || ['Tokyo Class'];
      if (
        db.programs.some(function (p) {
          return p.toLowerCase() === clean.toLowerCase();
        })
      ) {
        throw new Error('Program "' + clean + '" sudah ada.');
      }
      db.programs.push(clean);
      saveDb(db);
      return db.programs.slice();
    },

    async issueSp(payload) {
      var db = loadDb();
      var alasan = String(payload.alasan || '').trim();
      if (!alasan) throw new Error('Alasan SP wajib diisi.');
      db.spList = db.spList || [];
      var nextNum = String(db.spList.length + 1).padStart(3, '0');
      var todayStr = global.ATS_DATA.formatDateISO(new Date());
      var bulan = payload.bulan || todayStr.slice(0, 7);
      var adminUser = db.users.find(function (u) {
        return u.id === payload.adminId;
      });
      var newSp = {
        id: 'SP-' + nextNum + '-' + Date.now().toString().slice(-4),
        nomor: 'SP-' + nextNum + '/ATS/' + bulan,
        tanggal: todayStr,
        userId: payload.userId,
        bulan: bulan,
        alasan: alasan,
        catatanAdmin: String(payload.catatanAdmin || '').trim(),
        diterbitkanOleh: adminUser ? adminUser.name + ' (' + adminUser.id + ')' : payload.adminId,
        statusPenyerahan: 'Belum Diserahkan',
        diserahkanAt: null
      };
      db.spList.unshift(newSp);
      saveDb(db);
      return newSp;
    },

    async markSpDelivered(spId) {
      var db = loadDb();
      db.spList = db.spList || [];
      var sp = db.spList.find(function (x) {
        return x.id === spId;
      });
      if (!sp) throw new Error('Catatan SP tidak ditemukan.');
      sp.statusPenyerahan = 'Sudah Diserahkan';
      sp.diserahkanAt = new Date().toISOString();
      saveDb(db);
      return sp;
    },

    async updateSettings(newSettings) {
      var db = loadDb();
      var lat = Number(newSettings.schoolLat);
      var lng = Number(newSettings.schoolLng);
      var radius = Number(newSettings.radiusMeter);
      var batasAlpa = Number(newSettings.batasAlpa != null ? newSettings.batasAlpa : 2);
      var batasIzin = Number(newSettings.batasIzin != null ? newSettings.batasIzin : 3);

      if (isNaN(lat) || isNaN(lng)) {
        throw new Error('Koordinat sekolah tidak valid.');
      }
      if (isNaN(radius) || radius < 10) {
        throw new Error('Radius minimal 10 meter.');
      }
      if (isNaN(batasAlpa) || batasAlpa < 1 || isNaN(batasIzin) || batasIzin < 1) {
        throw new Error('Batas Alpa dan Izin minimal 1.');
      }

      db.settings = {
        schoolName: db.settings.schoolName || 'Akatsuki Tourism School',
        schoolLat: Number(lat.toFixed(6)),
        schoolLng: Number(lng.toFixed(6)),
        radiusMeter: Math.round(radius),
        jamMasuk: String(newSettings.jamMasuk || '08:00'),
        batasTerlambat: String(newSettings.batasTerlambat || '08:15'),
        jamPulang: String(newSettings.jamPulang || '12:00'),
        batasAlpa: Math.round(batasAlpa),
        batasIzin: Math.round(batasIzin),
        hariBelajar: Array.isArray(newSettings.hariBelajar) && newSettings.hariBelajar.length
          ? newSettings.hariBelajar
          : ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat']
      };
      saveDb(db);
      return Object.assign({}, db.settings);
    },

    getBackendUrl() {
      return getBackendUrl();
    },

    async setBackendUrl(url) {
      var clean = String(url || '').trim();
      if (clean) {
        localStorage.setItem(GAS_URL_KEY, clean);
      } else {
        localStorage.removeItem(GAS_URL_KEY);
      }
      return clean;
    },

    async testBackendConnection(urlOverride) {
      var target = String(urlOverride || getBackendUrl()).trim();
      if (!target) throw new Error('URL Backend kosong.');
      var res = await fetch(target, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'ping', payload: {} })
      });
      if (!res.ok) throw new Error('HTTP Error ' + res.status);
      var json = await res.json();
      if (!json || !json.ok) throw new Error((json && json.error) || 'Respon tidak valid');
      return json.data;
    }
  };

  // Wrapper otomatis ke Google Apps Script jika GAS_WEBAPP_URL terisi
  // Dilengkapi cache klien (20 detik) agar pindah tab terasa instan & otomatis terhapus saat ada perubahan data
  var localApi = Object.assign({}, api);
  var _memCache = {};
  var CACHE_TTL_MS = 20000;

  function clearRemoteCache() {
    _memCache = {};
  }

  async function cachedRemote(key, fetcher) {
    var entry = _memCache[key];
    if (entry && Date.now() - entry.ts < CACHE_TTL_MS) {
      return entry.data;
    }
    var data = await fetcher();
    _memCache[key] = { ts: Date.now(), data: data };
    return data;
  }

  api.logout = async function () {
    clearRemoteCache();
    return localApi.logout();
  };

  api.resetDemoData = async function (targetDate) {
    clearRemoteCache();
    if (!getBackendUrl()) return localApi.resetDemoData(targetDate);
    await callRemote('resetDemoData', { targetDate: targetDate || '' });
    return true;
  };

  api.login = async function (idInput, pinInput) {
    clearRemoteCache();
    if (!getBackendUrl()) return localApi.login(idInput, pinInput);
    var res = await callRemote('login', {
      id: idInput,
      pin: pinInput,
      deviceId: getDeviceId()
    });
    localStorage.setItem(
      SESSION_KEY,
      JSON.stringify({
        userId: res.user.id,
        activeViewRole: res.user.role,
        user: res.user
      })
    );
    return res;
  };

  api.changePin = async function (userId, oldPin, newPin) {
    clearRemoteCache();
    if (!getBackendUrl()) return localApi.changePin(userId, oldPin, newPin);
    var updated = await callRemote('changePin', {
      userId: userId,
      oldPin: oldPin,
      newPin: newPin
    });
    var raw = localStorage.getItem(SESSION_KEY);
    if (raw) {
      var ses = JSON.parse(raw);
      ses.user = updated;
      localStorage.setItem(SESSION_KEY, JSON.stringify(ses));
    }
    return updated;
  };

  api.getSettings = async function () {
    if (!getBackendUrl()) return localApi.getSettings();
    return cachedRemote('settings', function () {
      return callRemote('getSettings', {});
    });
  };

  api.getStudentDashboardData = async function (userId) {
    if (!getBackendUrl()) return localApi.getStudentDashboardData(userId);
    return cachedRemote('student:' + userId, function () {
      return callRemote('getStudentDashboardData', { userId: userId, deviceId: getDeviceId() });
    });
  };

  api.submitStudentAttendance = async function (payload) {
    clearRemoteCache();
    if (!getBackendUrl()) return localApi.submitStudentAttendance(payload);
    return callRemote('submitStudentAttendance', Object.assign({}, payload, { deviceId: getDeviceId() }));
  };

  api.submitLeaveRequest = async function (payload) {
    clearRemoteCache();
    if (!getBackendUrl()) return localApi.submitLeaveRequest(payload);
    return callRemote('submitLeaveRequest', payload);
  };

  api.getTeacherDashboardData = async function (teacherId) {
    if (!getBackendUrl()) return localApi.getTeacherDashboardData(teacherId);
    return cachedRemote('teacher:' + teacherId, function () {
      return callRemote('getTeacherDashboardData', { teacherId: teacherId });
    });
  };

  api.teacherCheckInOut = async function (payload) {
    clearRemoteCache();
    if (!getBackendUrl()) return localApi.teacherCheckInOut(payload);
    return callRemote('teacherCheckInOut', payload);
  };

  api.openSession = async function (teacherId) {
    clearRemoteCache();
    if (!getBackendUrl()) return localApi.openSession(teacherId);
    return callRemote('openSession', { teacherId: teacherId });
  };

  api.rotateQrToken = async function (teacherId) {
    clearRemoteCache();
    if (!getBackendUrl()) return localApi.rotateQrToken(teacherId);
    return callRemote('rotateQrToken', { teacherId: teacherId });
  };

  api.correctStudentStatus = async function (payload) {
    clearRemoteCache();
    if (!getBackendUrl()) return localApi.correctStudentStatus(payload);
    return callRemote('correctStudentStatus', payload);
  };

  api.closeSession = async function (teacherId) {
    clearRemoteCache();
    if (!getBackendUrl()) return localApi.closeSession(teacherId);
    return callRemote('closeSession', { teacherId: teacherId });
  };

  api.getAdminDashboardData = async function () {
    if (!getBackendUrl()) return localApi.getAdminDashboardData();
    return cachedRemote('admin', function () {
      return callRemote('getAdminDashboardData', {});
    });
  };

  api.createUser = async function (payload) {
    clearRemoteCache();
    if (!getBackendUrl()) return localApi.createUser(payload);
    return callRemote('createUser', payload);
  };

  api.importStudents = async function (rows) {
    clearRemoteCache();
    if (!getBackendUrl()) return localApi.importStudents(rows);
    return callRemote('importStudents', { rows: rows });
  };

  api.updateUser = async function (payload) {
    clearRemoteCache();
    if (!getBackendUrl()) return localApi.updateUser(payload);
    return callRemote('updateUser', payload);
  };

  api.resetUserPin = async function (userId) {
    clearRemoteCache();
    if (!getBackendUrl()) return localApi.resetUserPin(userId);
    return callRemote('resetUserPin', { userId: userId });
  };

  api.resetUserDevice = async function (userId) {
    clearRemoteCache();
    if (!getBackendUrl()) return localApi.resetUserDevice(userId);
    return callRemote('resetUserDevice', { userId: userId });
  };

  api.reviewLeaveRequest = async function (payload) {
    clearRemoteCache();
    if (!getBackendUrl()) return localApi.reviewLeaveRequest(payload);
    return callRemote('reviewLeaveRequest', payload);
  };

  api.getRecap = async function (filters) {
    if (!getBackendUrl()) return localApi.getRecap(filters);
    return cachedRemote('recap:' + JSON.stringify(filters || {}), function () {
      return callRemote('getRecap', filters);
    });
  };

  api.updateSettings = async function (newSettings) {
    clearRemoteCache();
    if (!getBackendUrl()) return localApi.updateSettings(newSettings);
    return callRemote('updateSettings', newSettings);
  };

  api.addProgram = async function (programName) {
    clearRemoteCache();
    if (!getBackendUrl()) return localApi.addProgram(programName);
    return callRemote('addProgram', { programName: programName });
  };

  api.issueSp = async function (payload) {
    clearRemoteCache();
    if (!getBackendUrl()) return localApi.issueSp(payload);
    return callRemote('issueSp', payload);
  };

  api.markSpDelivered = async function (spId) {
    clearRemoteCache();
    if (!getBackendUrl()) return localApi.markSpDelivered(spId);
    return callRemote('markSpDelivered', { spId: spId });
  };

  api.submitSppPayment = async function (payload) {
    clearRemoteCache();
    if (!getBackendUrl()) return localApi.submitSppPayment(payload);
    return callRemote('submitSppPayment', payload);
  };

  api.reviewSppPayment = async function (payload) {
    clearRemoteCache();
    if (!getBackendUrl()) return localApi.reviewSppPayment(payload);
    return callRemote('reviewSppPayment', payload);
  };

  global.ATS_API = api;
})(window);
