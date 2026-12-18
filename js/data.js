/**
 * Data dummy awal untuk Sistem Absensi Akatsuki Tourism School (ATS).
 * Catatan: Hanya untuk demo/penyimpanan lokal browser sebelum terhubung ke backend.
 */
(function (global) {
  'use strict';

  function formatDateISO(date) {
    var y = date.getFullYear();
    var m = String(date.getMonth() + 1).padStart(2, '0');
    var d = String(date.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + d;
  }

  function buildInitialData() {
    var today = new Date();
    var currentMonth = formatDateISO(today).slice(0, 7);

    var students = [
      { id: '2026001', name: 'Ayu Lestari', kelas: 'Tokyo Class' },
      { id: '2026002', name: 'Bagas Pratama', kelas: 'Tokyo Class' },
      { id: '2026003', name: 'Citra Dewi', kelas: 'Tokyo Class' },
      { id: '2026004', name: 'Dimas Saputra', kelas: 'Tokyo Class' },
      { id: '2026005', name: 'Eka Putri', kelas: 'Tokyo Class' }
    ];

    var users = [
      {
        id: 'G001',
        name: 'Budi Santoso, S.Par.',
        role: 'guru',
        canAdmin: false,
        pin: '654321',
        initialPin: '654321',
        mustChangePin: false,
        active: true,
        boundDeviceId: null,
        kelas: 'Pengampu Tokyo Class'
      },
      {
        id: 'A001',
        name: 'Siti Rahmawati',
        role: 'admin',
        canAdmin: true,
        pin: '654321',
        initialPin: '654321',
        mustChangePin: false,
        active: true,
        boundDeviceId: null,
        kelas: 'Tata Usaha / Admin'
      }
    ];

    students.forEach(function (s) {
      users.push({
        id: s.id,
        name: s.name,
        role: 'siswa',
        canAdmin: false,
        pin: '123456',
        initialPin: '123456',
        mustChangePin: true,
        active: true,
        boundDeviceId: null,
        kelas: s.kelas
      });
    });

    // Generate 10 hari kerja (Senin-Jumat) di bulan berjalan / terakhir
    // Agar peragaan batas PRD §8 akurat:
    // - 2026003: mencapai batas Alpa (2 Alpa)
    // - 2026004: melewati batas Izin (4 Izin -> masuk Perlu SP)
    // - 2026005: melewati batas Alpa (3 Alpa -> sudah punya SP)
    var sessions = [];
    var attendance = [];
    var statusMatrix = [
      ['Hadir', 'Hadir', 'Alpa', 'Izin', 'Alpa'],
      ['Hadir', 'Terlambat', 'Hadir', 'Izin', 'Alpa'],
      ['Hadir', 'Hadir', 'Alpa', 'Izin', 'Alpa'],
      ['Terlambat', 'Hadir', 'Hadir', 'Izin', 'Hadir'],
      ['Hadir', 'Sakit', 'Hadir', 'Hadir', 'Hadir'],
      ['Hadir', 'Hadir', 'Hadir', 'Hadir', 'Hadir'],
      ['Hadir', 'Terlambat', 'Hadir', 'Hadir', 'Hadir'],
      ['Hadir', 'Hadir', 'Hadir', 'Hadir', 'Terlambat'],
      ['Terlambat', 'Hadir', 'Hadir', 'Hadir', 'Hadir'],
      ['Hadir', 'Hadir', 'Hadir', 'Hadir', 'Hadir']
    ];

    // Kumpulkan tanggal Senin-Jumat dalam bulan berjalan (sebelum hari ini), jika kurang ambil awal bulan/mundur
    var workDates = [];
    var cursor = new Date(today);
    for (var step = 1; step <= 25 && workDates.length < 10; step++) {
      cursor = new Date(today);
      cursor.setDate(today.getDate() - step);
      var dow = cursor.getDay();
      if (dow === 0 || dow === 6) continue; // Lewati Sabtu & Minggu
      if (formatDateISO(cursor).slice(0, 7) === currentMonth) {
        workDates.push(formatDateISO(cursor));
      }
    }
    // Jika awal bulan belum punya 10 hari kerja, tambahkan hari kerja sebelumnya
    var extraStep = 1;
    while (workDates.length < 10 && extraStep < 30) {
      cursor = new Date(today);
      cursor.setDate(today.getDate() - extraStep);
      extraStep++;
      var dStr = formatDateISO(cursor);
      var dDow = cursor.getDay();
      if (dDow === 0 || dDow === 6) continue;
      if (workDates.indexOf(dStr) === -1) {
        workDates.push(dStr);
      }
    }

    workDates.forEach(function (dateStr, dayIdx) {
      var sessionId = 'SES-' + dateStr;
      sessions.push({
        id: sessionId,
        date: dateStr,
        openedBy: 'G001',
        openedAt: dateStr + 'T07:50:00',
        closedAt: dateStr + 'T12:05:00',
        status: 'closed'
      });

      var pattern = statusMatrix[dayIdx % statusMatrix.length];
      students.forEach(function (s, idx) {
        var st = pattern[idx];
        var checkIn = null;
        var checkOut = null;
        if (st === 'Hadir') {
          checkIn = '07:' + String(50 + idx).padStart(2, '0');
          checkOut = '12:0' + idx;
        } else if (st === 'Terlambat') {
          checkIn = '08:' + String(20 + idx).padStart(2, '0');
          checkOut = '12:05';
        }
        attendance.push({
          id: 'ATT-' + dateStr + '-' + s.id,
          sessionId: sessionId,
          date: dateStr,
          userId: s.id,
          status: st,
          checkInTime: checkIn,
          checkOutTime: checkOut,
          distanceMeter: st === 'Hadir' || st === 'Terlambat' ? 18 + idx * 7 : null,
          note: st === 'Izin' ? 'Izin keperluan pribadi' : st === 'Sakit' ? 'Surat keterangan sakit' : ''
        });
      });

      attendance.push({
        id: 'ATT-' + dateStr + '-G001',
        sessionId: sessionId,
        date: dateStr,
        userId: 'G001',
        status: 'Hadir',
        checkInTime: '07:45',
        checkOutTime: '12:10',
        distanceMeter: 12,
        note: ''
      });
    });

    // 1 pengajuan izin menunggu persetujuan
    var tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);
    if (tomorrow.getDay() === 6) tomorrow.setDate(tomorrow.getDate() + 2);
    if (tomorrow.getDay() === 0) tomorrow.setDate(tomorrow.getDate() + 1);

    var leaveRequests = [
      {
        id: 'IZN-001',
        userId: '2026002',
        date: formatDateISO(tomorrow),
        type: 'Izin',
        reason: 'Mengikuti lomba pariwisata tingkat kabupaten',
        proofName: 'surat_tugas_lomba.jpg',
        proofDataUrl: '',
        status: 'Menunggu',
        createdAt: new Date().toISOString(),
        reviewedBy: null,
        reviewedAt: null
      }
    ];

    // 1 SP contoh untuk siswa 2026005
    var spList = [
      {
        id: 'SP-001',
        nomor: 'SP-001/ATS/' + currentMonth,
        tanggal: formatDateISO(today),
        userId: '2026005',
        bulan: currentMonth,
        alasan: 'Alpa melebihi batas bulanan (3 dari 2)',
        catatanAdmin: 'Harap menghadap pembimbing akademik bersama orang tua/wali.',
        diterbitkanOleh: 'Siti Rahmawati (A001)',
        statusPenyerahan: 'Belum Diserahkan',
        diserahkanAt: null
      }
    ];

    return {
      users: users,
      sessions: sessions,
      attendance: attendance,
      leaveRequests: leaveRequests,
      correctionLogs: [],
      spList: spList,
      programs: ['Tokyo Class'],
      settings: {
        schoolName: 'Akatsuki Tourism School',
        schoolLat: -8.670458,
        schoolLng: 115.212629,
        radiusMeter: 100,
        jamMasuk: '08:00',
        batasTerlambat: '08:15',
        jamPulang: '12:00',
        batasAlpa: 2,
        batasIzin: 3,
        hariBelajar: ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat']
      },
      activeSession: null,
      qrToken: null
    };
  }

  global.ATS_DATA = {
    buildInitialData: buildInitialData,
    formatDateISO: formatDateISO
  };
})(window);
