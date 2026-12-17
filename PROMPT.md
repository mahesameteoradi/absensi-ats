Baca PRD.md di folder proyek ini sampai habis. PRD adalah acuan utama.

TUGAS
Buat FRONTEND SAJA untuk demo "Sistem Absensi Akatsuki Tourism School".

SEBELUM MENULIS KODE
Tampilkan rencana, struktur file, dan daftar halaman. Tanyakan hal yang belum jelas, lalu tunggu persetujuan saya.

TEKNOLOGI
- HTML, CSS, JavaScript murni. Tanpa framework dan tanpa proses build.
- Bisa di-hosting di GitHub Pages: path relatif, routing pakai hash.
- Struktur yang disarankan:
  index.html
  css/style.css
  js/app.js (routing dan pengecekan peran)
  js/data.js (data dummy)
  js/api.js (SEMUA akses data lewat sini, fungsi async, agar mudah diganti Google Apps Script)
  js/pages/ (login, siswa, guru, admin)
  logo.png (opsional)
  README.md
- Library QR dari CDN dengan versi yang dikunci.

SIMULASI
- Absen meminta lokasi asli dari browser dan menampilkan jarak ke titik sekolah.
- Tombol "Mode Demo" untuk memaksa hasil: berhasil, terlambat, di luar lokasi, QR kedaluwarsa, sudah absen.
- Tombol "Gunakan lokasi saat ini sebagai titik sekolah" di Pengaturan.
- Tombol "Simulasi pindai QR" di dashboard siswa, karena demo memakai satu perangkat.
- Tombol "Reset data demo".

URUTAN KERJA (berhenti setelah tiap tahap agar saya bisa cek)
1. Kerangka, login, ganti PIN, routing per peran
2. Dashboard Siswa
3. Dashboard Guru
4. Dashboard Admin
5. Uji semua kriteria selesai di PRD, perbaiki, lalu tulis README (cara menjalankan, deploy GitHub Pages, akun demo, skenario demo 5 menit)

ATURAN
- Jangan membuat backend.
- Jangan menambah fitur di luar PRD tanpa bertanya.
- Jangan klaim data aman atau tervalidasi server.
- Setelah tiap tahap, uji di browser ukuran HP dan laptop, lalu laporkan apa yang sudah dan belum berfungsi.
