/**
 * Data awal Sistem Absensi Akatsuki Tourism School (ATS).
 * Hanya berisi 1 akun Admin utama; akun Guru dan Siswa dibuat oleh Admin.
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
    var users = [
      {
        id: 'ADMIN160604',
        name: 'Administrator ATS',
        role: 'admin',
        canAdmin: true,
        pin: '!^06)$',
        initialPin: '!^06)$',
        mustChangePin: false,
        active: true,
        boundDeviceId: null,
        kelas: 'Admin'
      }
    ];

    return {
      users: users,
      sessions: [],
      attendance: [],
      leaveRequests: [],
      correctionLogs: [],
      spList: [],
      sppPayments: [],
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
