# Campus Hunt · CAMPEX 2027

Peserta membuka `/` atau `/peserta`. Panitia menggunakan `/panitia`.

## Saat acara

1. Webdev memilih kelas lalu menekan **Mulai sesi 1**. Setiap sesi berlangsung 40 menit dan berakhir otomatis. Setiap kelas hanya ikut sekali.
2. Setiap stand dapat menerbitkan 10 kode per sesi. Ingatkan peserta agar segera mengklaim kode untuk kelas mereka.
3. Setiap kode bernilai satu poin. Batas klaim adalah 10 menit setelah sesi asal berakhir. Sesi berikutnya harus dimulai manual oleh Webdev. Memulainya tidak mengakhiri masa klaim sebelumnya.
4. **Jeda** membekukan sisa waktu, penerbitan, dan klaim sesi aktif. **Lanjutkan** menjalankan kembali sisa waktu tersebut. Masa klaim sesi sebelumnya tetap berjalan.
5. Setelah semua 12 kelas mendapat sesi dan tenggat klaim terakhir lewat, server menandai permainan selesai. Perangkat berhenti mengecek status secara berkala setelah menerima konfirmasi ini. Peringkat akhir tetap terlihat di panel panitia dan bisa dimuat ulang manual. Saat masih ada kelas yang belum mendapat sesi, pembaruan tetap berjalan agar Webdev bisa memulai sesi berikutnya.

## Pengembangan

Gunakan Node.js 24. Jalankan `npm ci` lalu `npm test`. Pengujian menggunakan PostgreSQL lokal dalam memori dengan jam simulasi dan data contoh.

- `public/` berisi aset dan skrip hitung mundur. `api/entry.js` menyajikan halaman dari `game/` berdasarkan waktu server di `lib/opening.js`. Script permainan dan API peserta serta panitia terkunci sampai 11 Januari 2027 pukul 07.00 WIB. Pembukaan halaman tidak memulai sesi.
- `api/` dan `lib/` menangani permintaan dari situs, verifikasi akun dan cookie panitia di Vercel.
- Di Vercel, `HUNT_STAND_ACCOUNTS` digunakan khusus untuk stand 1–12 dan `EXPO_ACCOUNTS` hanya untuk Webdev (13). Keduanya berupa larik JSON privat berisi `id`, `salt`, dan `hash` scrypt 32 byte dalam format heksadesimal. Deploy ulang setelah rotasi.
- `supabase/functions/campus-hunt/` mengelola transaksi dan waktu di server. Endpoint internal tetap kompatibel dengan infrastruktur yang sudah ada. Saat menerbitkan fungsi, atur HUNT_GATEWAY_SHA256 ke digest heksadesimal SHA-256 dari kunci gateway Vercel. Jangan simpan kredensial di Git.
- Migrasi di `supabase/migrations/` ditujukan untuk skema campex yang sudah ada. Sesi tanpa tenggat merupakan arsip dan tidak masuk papan peringkat. Riwayat kode tetap disimpan untuk mencegah penerbitan ulang.
