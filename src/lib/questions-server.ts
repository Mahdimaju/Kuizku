import type { ServerAnswerKey } from "./types";

// Khusus server Route Handlers agar kunci jawaban tidak masuk bundle browser pemain.
export const SERVER_ANSWERS: readonly ServerAnswerKey[] = [
  {
    index: 0,
    correctIndex: 1,
    shortReason:
      "Tim IT masih bekerja secara reaktif menunggu keluhan. Dengan pemantauan sistem dan alarm batas aman (threshold), lonjakan beban terdeteksi lebih dulu sebelum aplikasi macet.",
  },
  {
    index: 1,
    correctIndex: 0,
    shortReason:
      "Menyimpan salinan di ruangan yang sama dan terus tercolok melanggar aturan 3-2-1: minimal 1 salinan wajib terpisah lokasi (offsite atau cloud) agar selamat dari bencana fisik maupun ransomware.",
  },
  {
    index: 2,
    correctIndex: 2,
    shortReason:
      "Backup hanyalah bahan mentahnya. Tanpa DRP (pembagian peran, jalur komunikasi, lokasi cadangan, dan latihan rutin), tim tetap bingung bertindak saat krisis terjadi.",
  },
  {
    index: 3,
    correctIndex: 1,
    shortReason:
      "RPO melihat ke belakang sebelum insiden: batas maksimal data yang rela hilang, seperti lupa klik Save saat mengetik tugas. Makin kecil RPO, makin sering backup harus berjalan.",
  },
  {
    index: 4,
    correctIndex: 3,
    shortReason:
      "RTO melihat ke depan setelah insiden: batas maksimal lamanya sistem boleh mati sampai layanan pulih kembali. Layanan kritikal seperti mobile banking menuntut RTO jauh lebih singkat daripada blog biasa.",
  },
];
