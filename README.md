# Sistem Absensi Akatsuki Tourism School (ATS)

Frontend aplikasi absensi berbasis QR Code + GPS untuk **Akatsuki Tourism School**. Dibangun dengan HTML, CSS, dan JavaScript murni tanpa framework atau proses build sehingga ringan dan siap di-hosting di GitHub Pages.

## Struktur File
```text
absensi/
├── index.html          # Shell utama & CDN library QR (versi dikunci)
├── css/
│   └── style.css       # Desain responsif (#0B6665, #0B3B42, #EAF3F3)
├── js/
│   ├── data.js         # Data dummy awal (siswa, guru, admin, riwayat 2 minggu, izin)
│   ├── api.js          # Seluruh akses data lewat fungsi async (localStorage)
│   ├── app.js          # Hash routing (#/...) dan penjagaan peran
│   └── pages/
│       ├── login.js    # Login & wajib ganti PIN pertama siswa
│       ├── siswa.js    # Dashboard Siswa (QR, GPS, Mode Demo, Riwayat, Izin, Profil)
│       ├── guru.js     # Dashboard Guru (Absen guru, Sesi, Layar QR 30 detik, Koreksi)
│       └── admin.js    # Dashboard Admin (Ringkasan, Pengguna, Absensi, Izin, Rekap CSV, Pengaturan)
├── PRD.md              # Dokumen spesifikasi kebutuhan produk
└── README.md           # Panduan penggunaan, deploy, dan skenario demo
```

---

## Cara Menjalankan Lokal
Karena menggunakan path relatif dan hash routing, aplikasi cukup dijalankan lewat server statis lokal:

```bash
# Menggunakan Python
python -m http.server 8080
```
Lalu buka `http://localhost:8080` di browser (HP atau laptop).

---

## Cara Deploy ke GitHub Pages
1. Upload seluruh isi folder proyek ke repository GitHub (misalnya branch `main`).
2. Masuk ke **Settings** &rarr; **Pages**.
3. Pada **Source**, pilih **Deploy from a branch**, pilih branch `main` dan folder `/ (root)`, lalu klik **Save**.
4. Tunggu beberapa saat hingga URL GitHub Pages aktif (misalnya `https://username.github.io/absensi/`).

*(Catatan: Anda dapat menaruh file `logo.png` di folder utama agar logo sekolah tampil otomatis menggantikan teks cadangan `ATS`.)*

---

## Akun Uji Coba
| Peran | ID | PIN Awal | Catatan |
|---|---|---|---|
| **Siswa** | `2026001` s.d. `2026005` | `123456` | Login pertama wajib ganti PIN (6 angka berbeda) & mengikat HP simulasi |
| **Guru** | `G001` | `654321` | Langsung masuk tanpa ganti PIN |
| **Admin** | `A001` | `654321` | Langsung masuk tanpa ganti PIN |

---

## Skenario Demo 5 Menit

1. **Login Siswa & Wajib Ganti PIN (1 menit)**
   - Masuk dengan ID `2026001` dan PIN `123456`.
   - Sistem mengarahkan ke halaman **Wajib Ganti PIN**. Masukkan PIN baru 6 angka (misal `222333`), lalu simpan untuk masuk ke Dashboard Siswa.

2. **Dashboard Siswa: GPS, Simulasi QR, & Mode Demo (1,5 menit)**
   - Klik **Simulasi pindai QR** (atau **Buka Kamera (Pindai QR)** jika memakai 2 perangkat).
   - Pada bagian **Mode Demo**, coba pilih skenario: *Berhasil (Hadir)*, *Terlambat*, *Di luar lokasi sekolah*, *QR kedaluwarsa*, dan *Sudah absen sebelumnya* untuk memperagakan semua kondisi.
   - Cek tab **Riwayat**, **Izin** (coba ajukan izin baru), dan **Profil**, lalu klik **Keluar**.

3. **Dashboard Guru: Buka Sesi, Layar QR 30 Detik, & Koreksi (1,5 menit)**
   - Masuk dengan ID `G001` dan PIN `654321`.
   - Coba **Absen Masuk Guru**, lalu klik **Buka Sesi Hari Ini**.
   - Klik **Tampilkan Layar QR** untuk melihat halaman QR khusus yang berganti otomatis tiap 30 detik dengan hitung mundur.
   - Kembali ke **Sesi**, klik **Koreksi** pada salah satu siswa dan isi alasan wajib, lalu coba **Tutup Sesi** (siswa yang belum absen & tanpa izin disetujui otomatis menjadi **Alpa**). Klik **Keluar**.

4. **Dashboard Admin: Persetujuan Izin, Pengguna, Rekap CSV, & Pengaturan (1 menit)**
   - Masuk dengan ID `A001` dan PIN `654321`.
   - Lihat **Ringkasan Hari Ini**, lalu buka **Persetujuan Izin** untuk menyetujui/menolak pengajuan izin yang menunggu.
   - Buka **Kelola Pengguna** untuk melihat fitur tambah/ubah akun, Reset PIN, dan Reset ikatan HP.
   - Buka **Rekap & Unduh CSV**, pilih rentang tanggal/siswa, dan klik **Unduh CSV**.
   - Buka **Pengaturan Sekolah** untuk melihat tombol **Gunakan lokasi saat ini sebagai titik sekolah** dan **Reset data demo**.

---

## Catatan Penyimpanan
Seluruh data pada tahap frontend ini disimpan di `localStorage` browser melalui [js/api.js](file:///c:/Kerjaan/absensi/js/api.js) agar mudah diganti dengan backend Google Apps Script + Google Sheets pada tahap integrasi berikutnya. Data antarperangkat tidak tersinkronisasi dan tidak divalidasi oleh server.
