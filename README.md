# Web Kuis Kelompok 3 TKTI (Next.js + Supabase)

Aplikasi kuis pembuka live untuk presentasi berpasangan Kelompok 3 Tata Kelola Teknologi Informasi (Monitoring, Backup, dan Pemulihan Bencana).

- Halaman peserta di HP: `/` (ketik nama panggilan tanpa login, jawab 5 soal kasus cepat, layar terkunci otomatis saat sesi PPT, skor pribadi di akhir).
- Halaman kontrol presenter di laptop/proyektor: `/host` (diproteksi PIN, QR Code otomatis, kontrol soal, kunci layar HP ke PPT, grafik distribusi jawaban A sampai D, reveal kunci, dan leaderboard).

## 1. Coba Langsung di Laptop (Mode Pratinjau Lokal)

Sebelum menghubungkan Supabase, kamu sudah bisa langsung latihan di laptop:

```powershell
cd "web-kuis"
npm.cmd install
npm.cmd run dev
```

Buka dua jendela browser:
- `http://localhost:3000/host` (masukkan PIN default lokal: `3311`)
- `http://localhost:3000` (uji masuk sebagai peserta)

Menjalankan unit test logika skor dan validasi sesi:

```powershell
npm.cmd test
```

## 2. Setup Supabase (Sekitar 3 Menit)

1. Buat project gratis baru di [Supabase](https://supabase.com).
2. Buka menu **SQL Editor** -> **New query**, tempel seluruh isi file `supabase/schema.sql`, lalu klik **Run**.
   - Script ini otomatis membuat tabel `quiz_state`, `players`, dan `answers`, mengaktifkan Row Level Security (`anon` hanya boleh membaca `quiz_state`), serta menyalakan Supabase Realtime pada `quiz_state`.
3. Buka **Project Settings** -> **API**, lalu salin tiga nilai berikut:
   - `Project URL` -> untuk `NEXT_PUBLIC_SUPABASE_URL`
   - `anon public` key -> untuk `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `service_role secret` key -> untuk `SUPABASE_SERVICE_ROLE_KEY` (jangan dibagikan ke publik)

Untuk tes lokal memakai Supabase, salin `.env.example` menjadi `.env.local` dan isi keempat nilainya (termasuk `HOST_PIN` baru pilihanmu).

## 3. Deploy Gratis ke Vercel

1. Push folder `web-kuis` ke repositori GitHub (atau impor langsung lewat Vercel CLI).
2. Di dashboard Vercel, pilih **Import Project**, atur **Root Directory** ke `web-kuis` jika satu repo bersama folder tugas.
3. Masukkan 4 **Environment Variables** sebelum klik **Deploy**:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `HOST_PIN` (contoh: angka rahasia 4 sampai 6 digit selain `3311`)
4. Setelah aktif, buka `https://<domain-kamu>.vercel.app/host` di laptop proyektor. QR Code di Lobby otomatis mengarah ke alamat domain Vercel tersebut.

## Tips Hari-H Presentasi

- Buka halaman `/host` 2 menit sebelum maju, klik **Reset Sesi**, dan cek QR Code tampil jelas.
- Pastikan aturan "tanpa ponsel" dari dosen hanya berlaku untuk presenter di depan (kamu dan partner mengendalikan dari laptop), sedangkan audiens memakai HP selama 3,5 menit kuis pembuka.
- Jika WiFi kampus memblokir WebSocket, halaman HP tetap otomatis sinkron lewat polling cadangan tiap 3 detik.
