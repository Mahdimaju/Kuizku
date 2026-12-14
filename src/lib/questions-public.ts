import type { PublicQuestion } from "./types";

export const QUESTION_DURATION_SEC = 35;

export const CHOICE_LABELS = ["A", "B", "C", "D"] as const;

export const PUBLIC_QUESTIONS: readonly PublicQuestion[] = [
  {
    index: 0,
    topic: "Pemantauan Sistem",
    presenterLabel: "Presenter 1",
    prompt:
      "Aplikasi kampus sering lemot tiap jam 8 pagi, tapi tim IT baru sadar setelah mahasiswa ramai protes di grup WA. Masalah paling mendasar ada di bagian mana?",
    choices: [
      "Kapasitas hard disk cadangan kurang besar",
      "Belum ada sistem pemantauan dan alarm batas aman",
      "Jadwal backup harian terlalu malam",
      "Belum menyiapkan kantor cadangan saat gempa",
    ],
  },
  {
    index: 1,
    topic: "Aturan Backup",
    presenterLabel: "Presenter 1",
    prompt:
      "Sebuah toko online rajin menyalin data tiap malam ke hard disk eksternal yang selalu dicolok di sebelah server utama. Saat ruang server kena banjir atau ransomware, kenapa datanya tetap bisa hilang semua?",
    choices: [
      "Karena belum punya salinan yang disimpan di lokasi terpisah",
      "Karena menyalin data seharusnya dilakukan seminggu sekali saja",
      "Karena hard disk eksternal tidak cocok untuk data transaksi",
      "Karena server seharusnya dimatikan setiap malam",
    ],
  },
  {
    index: 2,
    topic: "Pemulihan Bencana (DRP)",
    presenterLabel: "Presenter 2",
    prompt:
      "Backup data di cloud sebenarnya sudah lengkap. Namun saat server utama mati total, tim IT panik bingung siapa pegang akun admin, server pengganti belum disiapkan, dan pengguna dibiarkan tanpa kabar selama 6 jam. Apa yang belum dimiliki perusahaan ini?",
    choices: [
      "Kapasitas internet yang lebih cepat",
      "Penambahan jadwal backup otomatis",
      "Rencana pemulihan bencana (DRP) yang jelas",
      "Aplikasi pemantau suhu ruangan server",
    ],
  },
  {
    index: 3,
    topic: "RPO (Batas Hilang Data)",
    presenterLabel: "Presenter 2",
    prompt:
      "Kasus SIAKAD: backup terakhir jalan jam 08.00, lalu server mendadak rusak jam 10.00, dan berhasil nyala kembali jam 11.00 memakai data backup jam 08.00. Hilangnya data transaksi selama 2 jam (08.00 sampai 10.00) menggambarkan ukuran apa?",
    choices: [
      "RTO (Recovery Time Objective)",
      "RPO (Recovery Point Objective)",
      "Hot Site",
      "Alert Threshold",
    ],
  },
  {
    index: 4,
    topic: "RTO (Batas Waktu Mati)",
    presenterLabel: "Presenter 2",
    prompt:
      "Masih dari kasus SIAKAD tadi: server rusak jam 10.00 dan baru bisa diakses lagi oleh mahasiswa pada jam 11.00. Durasi layanan mati selama 1 jam (10.00 sampai 11.00) tersebut berkaitan langsung dengan target apa?",
    choices: [
      "RPO (Recovery Point Objective)",
      "Aturan Backup 3-2-1",
      "Incremental Backup",
      "RTO (Recovery Time Objective)",
    ],
  },
];
