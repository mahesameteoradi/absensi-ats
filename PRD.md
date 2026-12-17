# PRD: Sistem Absensi Akatsuki Tourism School (ATS)

Versi 1.1 · 17 Desember 2026 · Tahap: frontend demo

## 1. Latar belakang dan tujuan
ATS membutuhkan absensi siswa dan guru yang lebih ketat (QR + GPS) dengan rekap yang mudah dikelola.
Tujuan tahap ini: demo produk yang bisa diklik untuk meminta persetujuan atasan.
Pengguna: kurang dari 20 siswa dan 1 guru. Semua siswa punya HP.

## 2. Ruang lingkup
Termasuk: seluruh tampilan dan alur, data dummy, penyimpanan di localStorage, hosting GitHub Pages.
Tidak termasuk: backend, Google Sheets, keamanan sungguhan, sinkronisasi antarperangkat, notifikasi.
Tahap berikutnya: backend Google Apps Script + Google Sheets.

## 3. Peran
| Peran | Hak |
|---|---|
| Siswa | Absen, ajukan izin, lihat data sendiri |
| Guru | Absen mengajar, buka/tutup sesi, koreksi status |
| Admin | Kelola akun dan data, setujui izin, rekap, pengaturan |

Akun Guru dan Admin dipisah (tidak merangkap). Akun hanya dibuat admin, tidak ada pendaftaran mandiri.

## 4. Kebutuhan fungsional

### Login
- L1. Satu halaman untuk semua: ID dan PIN. Peran dikenali otomatis.
- L2. Pesan error jelas untuk ID/PIN salah atau akun nonaktif.
- L3. Login pertama wajib ganti PIN (6 angka, berbeda dari PIN awal) untuk akun siswa. Akun demo Guru (`G001`) dan Admin (`A001`) langsung masuk tanpa wajib ganti PIN.
- L4. HP terikat ke akun siswa saat login pertama (disimulasikan).
- L5. Ada tombol keluar.

### Siswa
- S1. Status sesi hari ini, lokasi, dan status absen.
- S2. Absen Masuk dan Absen Pulang.
- S3. Ringkasan bulan ini: Hadir, Terlambat, Izin, Sakit, Alpa, persentase.
- S4. Riwayat kehadiran.
- S5. Ajukan izin/sakit: tanggal, jenis, alasan, foto bukti; lihat status persetujuan.
- S6. Profil dan ganti PIN.

### Guru
- G1. Absen Masuk dan Pulang guru.
- G2. Buka Sesi.
- G3. Layar QR khusus (tanpa data lain), berganti tiap 30 detik dengan hitung mundur.
- G4. Daftar siswa sudah/belum absen.
- G5. Koreksi status, alasan wajib diisi.
- G6. Tutup Sesi dengan konfirmasi; yang belum absen dan tanpa izin jadi Alpa.
- G7. Riwayat sesi.

### Admin
- A1. Ringkasan hari ini.
- A2. Tambah, ubah, nonaktifkan siswa dan guru.
- A3. Reset PIN dan ikatan HP.
- A4. Data absensi dengan pencarian.
- A5. Setujui atau tolak izin.
- A6. Rekap per rentang tanggal dan per orang, unduh CSV.
- A7. Pengaturan: titik lokasi, radius, jam masuk, jam pulang, batas terlambat.
- A8. Riwayat koreksi: pengubah, waktu, nilai lama, nilai baru, alasan.

## 5. Aturan bisnis
- Status: Hadir, Terlambat, Izin, Sakit, Alpa.
- Absen diterima jika sesi dibuka, QR berlaku, jarak <= radius, dan HP cocok.
- Satu siswa hanya satu absen masuk per sesi.
- Absen Pulang hanya bisa setelah Absen Masuk.
- Persentase kehadiran = (Hadir + Terlambat) / jumlah sesi. (Asumsi, perlu disetujui.)
- Nilai contoh, bisa diubah: masuk 08.00, terlambat setelah 08.15, pulang 16.00, radius 100 m.

## 6. Kebutuhan non-fungsional
- Web responsif: Siswa dan Guru utamakan HP (390px), Admin utamakan laptop.
- Tanpa instal aplikasi. Bahasa Indonesia.
- Tombol minimal 44px, kontras teks jelas.
- Lokasi hanya diminta saat menekan tombol absen.
- Label "Versi Demo" selalu terlihat.

## 7. Desain
- Warna: utama #0B6665, gelap #0B3B42, latar lembut #EAF3F3, latar putih.
- Nama "Akatsuki Tourism School" di login dan header. Logo: logo.png, cadangan teks "ATS".
- Siswa: status sesi, tombol absen besar, ringkasan, riwayat, navigasi bawah.
- Guru: tombol absen guru, QR, daftar siswa, Koreksi, Tutup Sesi.
- Admin: menu samping, kartu ringkasan, persetujuan izin, tabel rekap.

## 8. Data dummy
- Siswa: 2026001 sampai 2026005, PIN awal 123456, nama fiktif.
- Guru: G001, PIN 654321.
- Admin: A001, PIN 654321.
- Riwayat contoh 2 minggu dan 1 pengajuan izin menunggu.

## 9. Kriteria selesai
1. Semua menu bisa diklik, tidak ada halaman kosong.
2. Alur login, ganti PIN, buka sesi, absen, tutup sesi, rekap, unduh CSV berjalan.
3. Mode Demo dapat memperagakan: berhasil, terlambat, di luar lokasi, QR kedaluwarsa, sudah absen.
4. Tampil baik di HP dan laptop, tanpa error di console.
5. Bisa dibuka di GitHub Pages.

## 10. Keterbatasan demo
Data tiap perangkat terpisah. Demo dilakukan di satu perangkat dengan berganti akun. PIN dan data tidak aman untuk data asli.

## 11. Belum diputuskan
Jam masuk/pulang, batas terlambat, persentase minimal, penanggung jawab admin.
