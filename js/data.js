/**
 * Data dummy awal untuk Sistem Absensi Akatsuki Tourism School (ATS).
 * Catatan: Hanya untuk demo frontend (disimpan di localStorage, bukan server).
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
    var students = [
      { id: '2026001', name: 'Ayu Lestari', kelas: 'XII Perhotelan A' },
      { id: '2026002', name: 'Bagas Pratama', kelas: 'XII Perhotelan A' },
      { id: '2026003', name: 'Citra Dewi', kelas: 'XII Perhotelan A' },
      { id: '2026004', name: 'Dimas Saputra', kelas: 'XII Perhotelan A' },
      { id: '2026005', name: 'Eka Putri', kelas: 'XII Perhotelan A' }
    ];

    var users = [
      {
        id: 'G001',
        name: 'Budi Santoso, S.Par.',
        role: 'guru',
        canAdmin: false,
        pin: '654321',
        initialPin: '654321',
        mustChangePin: false, // Akun demo guru langsung masuk
        active: true,
        boundDeviceId: null,
        kelas: 'Pengampu Perhotelan'
      },
      {
        id: 'A001',
        name: 'Siti Rahmawati',
        role: 'admin',
        canAdmin: true,
        pin: '654321',
        initialPin: '654321',
        mustChangePin: false, // Akun demo admin langsung masuk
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
        mustChangePin: true, // L3: Login pertama wajib ganti PIN
        active: true,
        boundDeviceId: null, // L4: Terikat saat login pertama
        kelas: s.kelas
      });
    });

    // Generate riwayat contoh 2 minggu terakhir (hari kerja Senin-Sabtu, sebelum hari ini)
    var sessions = [];
    var attendance = [];
    var statusPattern = [
      ['Hadir', 'Hadir', 'Terlambat', 'Hadir', 'Hadir'],
      ['Hadir', 'Terlambat', 'Hadir', 'Izin', 'Hadir'],
      ['Hadir', 'Hadir', 'Hadir', 'Hadir', 'Sakit'],
      ['Terlambat', 'Hadir', 'Hadir', 'Hadir', 'Hadir'],
      ['Hadir', 'Hadir', 'Alpa', 'Hadir', 'Hadir']
    ];

    var dayOffset = 1;
    var generatedDays = 0;
    while (generatedDays < 12 && dayOffset < 25) {
      var d = new Date(today);
      d.setDate(today.getDate() - dayOffset);
      dayOffset++;
      if (d.getDay() === 0) continue; // Lewati hari Minggu

      var dateStr = formatDateISO(d);
      var sessionId = 'SES-' + dateStr;
      sessions.push({
        id: sessionId,
        date: dateStr,
        openedBy: 'G001',
        openedAt: dateStr + 'T07:45:00',
        closedAt: dateStr + 'T16:05:00',
        status: 'closed'
      });

      var pattern = statusPattern[generatedDays % statusPattern.length];
      students.forEach(function (s, idx) {
        var st = pattern[idx];
        var checkIn = null;
        var checkOut = null;
        if (st === 'Hadir') {
          checkIn = '07:' + String(50 + idx).padStart(2, '0');
          checkOut = '16:0' + idx;
        } else if (st === 'Terlambat') {
          checkIn = '08:' + String(20 + idx).padStart(2, '0');
          checkOut = '16:05';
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
          note: st === 'Izin' ? 'Izin acara keluarga' : st === 'Sakit' ? 'Surat dokter' : ''
        });
      });

      // Absen guru pada sesi tersebut
      attendance.push({
        id: 'ATT-' + dateStr + '-G001',
        sessionId: sessionId,
        date: dateStr,
        userId: 'G001',
        status: 'Hadir',
        checkInTime: '07:40',
        checkOutTime: '16:10',
        distanceMeter: 12,
        note: ''
      });

      generatedDays++;
    }

    // 1 pengajuan izin menunggu persetujuan
    var tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);
    var leaveRequests = [
      {
        id: 'IZN-001',
        userId: '2026002',
        date: formatDateISO(tomorrow),
        type: 'Izin',
        reason: 'Mengikuti lomba pariwisata tingkat kabupaten',
        proofName: 'surat_tugas_lomba.jpg',
        proofDataUrl: '',
        status: 'Menunggu', // Menunggu | Disetujui | Ditolak
        createdAt: new Date().toISOString(),
        reviewedBy: null,
        reviewedAt: null
      }
    ];

    return {
      users: users,
      sessions: sessions,
      attendance: attendance,
      leaveRequests: leaveRequests,
      correctionLogs: [],
      settings: {
        schoolName: 'Akatsuki Tourism School',
        schoolLat: -8.670458,
        schoolLng: 115.212629,
        radiusMeter: 100,
        jamMasuk: '08:00',
        batasTerlambat: '08:15',
        jamPulang: '16:00'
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
