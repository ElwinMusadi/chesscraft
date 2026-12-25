import type { Kind } from '../engine/table';
import LINES from './endgame-lines.json';

export interface EndgameTask {
  fen: string;
  /** Sisi pemain. Kosong berarti sisi yang mendapat giliran pertama. */
  side?: 'w' | 'b';
  ask: string;
  hint: string;
  /** Petak yang diwarnai saat petunjuk dibuka. */
  zone?: string;
  /** Varian teknik. Tanpa ini, soal dimainkan bebas melawan lawan yang sempurna. */
  line?: string;
  /** Penjelasan setelah langkah tertentu di varian, menurut urutannya dari 0. */
  notes?: Record<number, string>;
}

export interface EndgameLesson {
  slug: string;
  name: string;
  group: 'mat' | 'pion' | 'perwira';
  summary: string;
  ideas: string[];
  tasks: EndgameTask[];
  /** Setelah soal tetap habis, posisi acak dari tabel ini bisa terus dilatih. */
  random?: { kind: Kind; side: 'w' | 'b' };
}

export const GROUP_NAMES: Record<EndgameLesson['group'], string> = {
  mat: 'Mat dasar',
  pion: 'Raja dan pion',
  perwira: 'Benteng dan menteri',
};

export const ENDGAMES: EndgameLesson[] = [
  {
    slug: 'menteri',
    name: 'Menteri lawan raja',
    group: 'mat',
    summary: 'Menteri mengurung dari jauh, lalu raja sendiri datang membantu. Paling lama sepuluh langkah.',
    ideas: [
      'Tempatkan menteri sejauh lompatan kuda dari raja lawan. Ke mana pun raja itu pergi, ikuti dengan bentuk yang sama, dan ruangnya menyempit sendiri.',
      'Begitu raja lawan terkurung di tepi, hentikan menteri. Sekarang giliran rajamu berjalan mendekat.',
      'Sisakan selalu satu petak untuk raja lawan sampai matnya siap. Tanpa petak dan tanpa skak berarti pat.',
    ],
    tasks: [
      {
        fen: '8/8/8/8/8/2K5/6Q1/k7 w - - 0 1',
        ask: 'Mat dalam satu langkah. Hati-hati, ada langkah yang berakhir pat.',
        hint: 'Qc2 menutup semua petak tetapi tidak memberi skak. Cari petak yang melakukan keduanya.',
      },
      {
        fen: '7k/8/5K2/8/8/8/8/1Q6 w - - 0 1',
        ask: 'Mat dalam dua langkah. Dua langkah yang tampak bagus berakhir pat.',
        hint: 'Beri raja lawan satu petak. Bawa rajamu ke g6, lalu menteri memberi skak di baris terakhir.',
      },
      {
        fen: '8/8/3k4/8/8/8/8/KQ6 w - - 0 1',
        ask: 'Raja lawan masih di tengah. Kurung dulu, baru bawa rajamu.',
        hint: 'Taruh menteri sejauh lompatan kuda dari raja lawan, lalu tiru setiap langkahnya.',
      },
      {
        fen: '8/8/8/3k4/8/8/8/Q6K w - - 0 1',
        ask: 'Ulangi caranya dari sudut lain, dengan rajamu lebih jauh.',
        hint: 'Menteri tidak perlu memberi skak. Yang penting ruang geraknya mengecil setiap langkah.',
      },
    ],
    random: { kind: 'q', side: 'w' },
  },
  {
    slug: 'benteng',
    name: 'Benteng lawan raja',
    group: 'mat',
    summary: 'Benteng membuat tembok, raja berhadapan muka, lalu benteng memberi skak. Ulangi sampai tepi.',
    ideas: [
      'Benteng membuat tembok di satu baris atau lajur. Raja lawan tidak bisa menyeberanginya.',
      'Tunggu sampai kedua raja berhadapan dengan satu petak di antaranya dan giliranmu. Skak dari samping memaksanya mundur satu baris.',
      'Kalau kedua raja sudah dekat tetapi belum berhadapan, geser benteng di sepanjang temboknya. Lawanlah yang harus bergerak.',
    ],
    tasks: [
      {
        fen: '4k3/8/4K3/8/8/8/8/R7 w - - 0 1',
        ask: 'Kedua raja sudah berhadapan. Mat dalam satu langkah.',
        hint: 'Rajamu sudah menutup d7, e7, dan f7. Tinggal skak di baris terakhir.',
      },
      {
        fen: '5k2/8/4K3/8/8/8/8/R7 w - - 0 1',
        ask: 'Mat dalam dua langkah. Kamu perlu langkah yang menunggu.',
        hint: 'Tutup lajur g dengan Rg1. Raja lawan hanya bisa ke e8, tepat di hadapan rajamu.',
        zone: 'g7 g8',
      },
      {
        fen: '3k4/7R/8/3K4/8/8/8/8 w - - 0 1',
        ask: 'Raja lawan sudah di tepi. Bawa rajamu ke hadapannya.',
        hint: 'Benteng di baris ketujuh sudah menjadi tembok. Biarkan di sana dan gerakkan rajamu.',
        zone: 'a7 b7 c7 d7 e7 f7 g7',
      },
      {
        fen: '8/8/3k4/8/3K4/8/8/7R w - - 0 1',
        ask: 'Dari tengah papan. Dorong raja lawan baris demi baris.',
        hint: 'Kedua raja sudah berhadapan. Skak dari samping memaksanya mundur ke baris ketujuh.',
      },
      {
        fen: '8/8/8/4k3/8/8/8/R3K3 w - - 0 1',
        ask: 'Raja dan bentengmu masih di rumah. Ini jalan lengkapnya.',
        hint: 'Buat tembok lebih dulu, lalu bawa raja ke tengah. Kalau benteng diserang, pindahkan ke sisi lain di baris yang sama.',
      },
    ],
    random: { kind: 'r', side: 'w' },
  },
  {
    slug: 'dua-benteng',
    name: 'Dua benteng',
    group: 'mat',
    summary: 'Mat tangga: satu benteng menjaga baris, yang lain memberi skak di baris berikutnya.',
    ideas: [
      'Satu benteng menjaga baris, benteng lain memberi skak di baris berikutnya. Raja lawan mundur satu baris setiap kali.',
      'Kalau raja lawan mendekati bentengmu, pindahkan benteng itu ke ujung lain di baris yang sama.',
      'Rajamu tidak perlu ikut bekerja.',
    ],
    tasks: [
      {
        fen: '8/8/3k4/R7/1R6/8/8/6K1 w - - 0 1',
        ask: 'Tangganya sudah siap. Naik satu baris setiap langkah.',
        hint: 'Benteng a5 menjaga baris kelima. Skak dari baris keenam dengan benteng yang lain.',
        zone: 'a5 b5 c5 d5 e5 f5 g5 h5',
      },
      {
        fen: '8/8/8/4k3/8/8/8/RR4K1 w - - 0 1',
        ask: 'Susun tangganya sendiri dari baris pertama.',
        hint: 'Ra4 memotong papan di baris keempat. Benteng lain lalu memberi skak di baris kelima.',
        zone: 'a4 b4 c4 d4 e4 f4 g4 h4',
      },
    ],
  },
  {
    slug: 'bujur-sangkar',
    name: 'Aturan bujur sangkar',
    group: 'pion',
    summary: 'Bisakah raja mengejar pion yang berlari? Bayangkan sebuah persegi, dan jawabannya langsung terlihat.',
    ideas: [
      'Hitung petak dari pion sampai petak promosinya. Itulah satu sisi persegi, dan persegi itu membentang ke arah raja lawan.',
      'Kalau raja lawan bisa masuk ke persegi pada gilirannya, pion terkejar. Kalau tidak, pion lolos.',
      'Pion yang masih di baris asalnya boleh maju dua petak, jadi hitung perseginya dari satu petak di depannya.',
    ],
    tasks: [
      {
        fen: '8/8/8/5k2/P7/8/8/7K w - - 0 1',
        ask: 'Hanya satu langkah yang menang.',
        hint: 'Setelah a5, perseginya a5 sampai d8. Dari f5, raja lawan tidak bisa masuk dalam satu langkah.',
        zone: 'a5 b5 c5 d5 a6 b6 c6 d6 a7 b7 c7 d7 a8 b8 c8 d8',
      },
      {
        fen: '8/8/8/5k2/P7/8/8/7K b - - 0 1',
        ask: 'Posisi yang sama, tetapi kamu Hitam dan giliranmu. Kejar pionnya.',
        hint: 'Perseginya a4 sampai e8. Masuklah sekarang juga.',
        zone: 'a4 b4 c4 d4 e4 a5 b5 c5 d5 e5 a6 b6 c6 d6 e6 a7 b7 c7 d7 e7 a8 b8 c8 d8 e8',
      },
      {
        fen: '8/8/6k1/2P5/8/8/8/7K w - - 0 1',
        ask: 'Lari atau bawa raja dulu?',
        hint: 'Setelah c6, perseginya menyusut menjadi c6 sampai e8. Raja lawan di g6 terlambat selangkah.',
        zone: 'c6 d6 e6 c7 d7 e7 c8 d8 e8',
      },
      {
        fen: '8/8/4k3/P7/8/8/8/6K1 b - - 0 1',
        ask: 'Kamu Hitam. Tiga petak menyelamatkanmu.',
        hint: 'Perseginya a5 sampai d8. Pilih petak mana pun di dalamnya.',
        zone: 'a5 b5 c5 d5 a6 b6 c6 d6 a7 b7 c7 d7 a8 b8 c8 d8',
      },
      {
        fen: '8/8/8/6k1/8/8/P7/7K b - - 0 1',
        ask: 'Pion masih di baris asalnya. Hitung dengan benar.',
        hint: 'Pion bisa maju dua petak, jadi perseginya dihitung dari a3: a3 sampai f8.',
        zone: 'a3 b3 c3 d3 e3 f3 a4 b4 c4 d4 e4 f4 a5 b5 c5 d5 e5 f5 a6 b6 c6 d6 e6 f6 a7 b7 c7 d7 e7 f7 a8 b8 c8 d8 e8 f8',
      },
    ],
  },
  {
    slug: 'oposisi',
    name: 'Oposisi',
    group: 'pion',
    summary: 'Dua raja berhadapan, dan yang harus melangkah dialah yang mengalah.',
    ideas: [
      'Dua raja yang berhadapan dengan satu petak di antaranya berada dalam oposisi. Yang mendapat giliran harus menyingkir.',
      'Rebut petak di depan pion dengan raja, baru dorong pionnya.',
      'Raja di baris keenam, di depan pionnya sendiri, selalu menang siapa pun yang melangkah. Kecualinya hanya pion tepi.',
    ],
    tasks: [
      {
        fen: '4k3/8/8/4K3/4P3/8/8/8 w - - 0 1',
        ask: 'Raja lawan di tepi. Rebut petak di depan pionmu.',
        hint: 'Bawa raja ke baris keenam. Mendorong pion sekarang hanya menghasilkan remis.',
        zone: 'd6 e6 f6',
      },
      {
        fen: '8/8/4k3/8/4K3/8/4P3/8 w - - 0 1',
        ask: 'Kedua raja berhadapan dan giliranmu. Kamu punya satu langkah cadangan.',
        hint: 'e3 menyerahkan giliran kepada lawan. Sekarang dia yang harus menyingkir.',
      },
      {
        fen: '3k4/8/3K4/3P4/8/8/8/8 w - - 0 1',
        ask: 'Rajamu sudah di baris keenam, tetapi menghalangi pionnya sendiri.',
        hint: 'Menyingkir ke samping sambil tetap di baris keenam, supaya pion bisa maju.',
        zone: 'c6 e6',
      },
      {
        fen: '8/3k4/8/2K5/2P5/8/8/8 w - - 0 1',
        ask: 'Raja lawan sedikit di samping. Lewati dia.',
        hint: 'Petak kuncinya b6, c6, dan d6. Pilih jalan yang tidak bisa ditutup raja lawan.',
        zone: 'b6 c6 d6',
      },
      {
        fen: '3k4/8/2KP4/8/8/8/8/8 w - - 0 1',
        ask: 'Satu langkah menang, semua yang lain remis.',
        hint: 'Kalau pion sampai di baris ketujuh tanpa memberi skak, raja lawan harus menyingkir.',
      },
    ],
    random: { kind: 'p', side: 'w' },
  },
  {
    slug: 'petak-kunci',
    name: 'Raja di depan pion',
    group: 'pion',
    summary: 'Pion punya petak kunci. Kalau rajamu menginjak salah satunya, partainya menang.',
    ideas: [
      'Untuk pion yang belum melewati tengah papan, petak kuncinya tiga: dua baris di depan pion, di lajurnya sendiri dan di kiri kanannya.',
      'Begitu rajamu menginjak salah satunya, kamu menang siapa pun yang melangkah. Jadi raja jalan dulu, pion belakangan.',
      'Pion yang didorong terlalu cepat menggeser petak kunci menjauh dari rajamu.',
    ],
    tasks: [
      {
        fen: '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1',
        ask: 'Semua masih di rumah. Pion atau raja dulu?',
        hint: 'Petak kunci pion e2 adalah d4, e4, dan f4. Berlombalah ke sana dengan raja.',
        zone: 'd4 e4 f4',
      },
      {
        fen: '8/8/4k3/8/8/4KP2/8/8 w - - 0 1',
        ask: 'Raja lawan juga mengejar petak kuncimu.',
        hint: 'Petak kunci pion f3 adalah e5, f5, dan g5. Rebut oposisi di e4 lebih dulu.',
        zone: 'e5 f5 g5',
      },
      {
        fen: '8/5k2/8/8/8/8/3P4/3K4 w - - 0 1',
        ask: 'Hanya satu langkah raja yang menang.',
        hint: 'Petak kuncinya c4, d4, dan e4. Pilih sisi yang paling jauh dari raja lawan.',
        zone: 'c4 d4 e4',
      },
      {
        fen: '8/4k3/8/8/8/2P5/2K5/8 w - - 0 1',
        ask: 'Jalan memutar kadang lebih cepat.',
        hint: 'Petak kunci pion c3 adalah b5, c5, dan d5. Lewati sisi yang jauh dari raja lawan.',
        zone: 'b5 c5 d5',
      },
      {
        fen: '8/3k4/8/8/2K5/5P2/8/8 w - - 0 1',
        ask: 'Pionmu jauh dari raja. Apakah masih menang?',
        hint: 'Petak kunci pion f3 adalah e5, f5, dan g5. Hadapi raja lawan di d5 supaya dia tidak sampai lebih dulu.',
        zone: 'e5 f5 g5',
      },
    ],
    random: { kind: 'p', side: 'w' },
  },
  {
    slug: 'bertahan',
    name: 'Bertahan melawan pion',
    group: 'pion',
    summary: 'Kamu tinggal raja, lawan punya pion. Dengan langkah yang tepat, hasilnya tetap remis.',
    ideas: [
      'Berdirilah di depan pion. Selama kamu di sana, pion tidak bisa lewat.',
      'Kalau harus mundur, mundur lurus ke belakang di lajur pion. Mundur ke samping kalah.',
      'Begitu raja lawan maju, hadapi dia dengan satu petak di antaranya. Di baris terakhir, lawan hanya mendapat pat.',
    ],
    tasks: [
      {
        fen: '8/3k4/3P4/3K4/8/8/8/8 b - - 0 1',
        ask: 'Kamu harus mundur. Tiga petak, hanya satu yang remis.',
        hint: 'Mundur lurus ke d8. Setelah itu, ke mana pun raja lawan maju, kamu bisa menghadapinya.',
      },
      {
        fen: '4k3/8/4PK2/8/8/8/8/8 b - - 0 1',
        ask: 'Satu petak remis, satu petak kalah.',
        hint: 'Hadapi raja lawan di lajur yang sama. Setelah e7+ kamu bisa ke e8, dan lawan hanya mendapat pat.',
      },
      {
        fen: '8/8/4k3/8/4PK2/8/8/8 b - - 0 1',
        ask: 'Raja lawan bersiap maju lewat samping.',
        hint: 'Rebut oposisi dengan berdiri tepat di hadapannya.',
      },
      {
        fen: '8/4k3/8/3KP3/8/8/8/8 b - - 0 1',
        ask: 'Tutup jalan raja lawan.',
        hint: 'Raja lawan di d5. Petak yang berhadapan dengannya adalah d7.',
      },
      {
        fen: '8/8/8/3k4/8/3PK3/8/8 b - - 0 1',
        ask: 'Pion masih jauh, tetapi salah langkah sekarang sudah kalah.',
        hint: 'Aturannya sama di mana pun: berdiri berhadapan dengan raja lawan.',
      },
    ],
    random: { kind: 'p', side: 'b' },
  },
  {
    slug: 'pion-tepi',
    name: 'Pion tepi',
    group: 'pion',
    summary: 'Pion di lajur a dan h adalah pengecualian: raja yang sampai di pojok tidak bisa diusir.',
    ideas: [
      'Kalau raja yang bertahan sampai di pojok depan pion tepi, hasilnya remis.',
      'Karena itu penyerang harus menutup jalan ke pojok sebelum mendorong pion.',
      'Raja penyerang juga bisa terkurung di depan pionnya sendiri.',
    ],
    tasks: [
      {
        fen: '3k4/8/1K6/P7/8/8/8/8 b - - 0 1',
        ask: 'Kamu Hitam. Lari ke pojok sebelum jalannya ditutup.',
        hint: 'Dari c8 kamu bisa terus ke b8 dan a8.',
        zone: 'a8 b8 c8',
      },
      {
        fen: '3k4/8/K7/P7/8/8/8/8 w - - 0 1',
        ask: 'Sekarang kamu Putih. Tutup jalan ke pojok.',
        hint: 'Kb7 menjaga a8, b8, dan c8 sekaligus. Setelah itu pion bebas berlari.',
        zone: 'a8 b8 c8',
      },
      {
        fen: '2k5/8/K7/P7/8/8/8/8 b - - 0 1',
        ask: 'Dua petak menahan remis. Pilih salah satunya.',
        hint: 'Masuk ke b8, atau kurung raja lawan dari c7.',
        zone: 'b8 c7',
      },
    ],
  },
  {
    slug: 'terobosan',
    name: 'Terobosan pion',
    group: 'pion',
    summary: 'Tiga pion lawan tiga pion, kedua raja jauh. Dua pion dikorbankan supaya yang ketiga lolos.',
    ideas: [
      'Mulai dari pion tengah. Pengambilan dari sisi mana pun membuka jalan di sisi yang lain.',
      'Korban kedua datang dari sisi yang berlawanan dengan pion lawan yang mengambil.',
      'Trik ini hanya jalan kalau raja lawan terlalu jauh untuk mengejar. Periksa dengan aturan bujur sangkar.',
    ],
    tasks: [
      {
        fen: '7k/ppp5/8/PPP5/8/8/8/7K w - - 0 1',
        ask: 'Kedua raja terlalu jauh. Loloskan satu pion.',
        hint: 'Mulai dari pion tengah.',
        line: 'b6 axb6 c6 bxc6 a6',
        notes: {
          1: 'Hitam mengambil dari sisi a, jadi lajur a sekarang terbuka.',
          3: 'Pion b7 sudah pergi. Tidak ada lagi yang menjaga a6.',
          4: 'Pion a tidak terkejar lagi. Dua pion ditukar dengan satu menteri.',
        },
      },
      {
        fen: '7k/ppp5/8/PPP5/8/8/8/7K w - - 0 1',
        ask: 'Posisi yang sama, tetapi lawan mengambil dari sisi lain.',
        hint: 'Mulainya sama. Perhatikan dari sisi mana lawan mengambil.',
        line: 'b6 cxb6 a6 bxa6 c6',
        notes: {
          1: 'Kali ini Hitam mengambil dari sisi c, jadi lajur c yang terbuka.',
          3: 'Pion b7 sudah pergi. Jalan pion c bersih.',
          4: 'Pion c tidak terkejar lagi.',
        },
      },
    ],
  },
  {
    slug: 'lucena',
    name: 'Posisi Lucena',
    group: 'perwira',
    summary: 'Benteng dan pion lawan benteng, dengan rajamu di petak promosi. Kemenangannya dibangun dengan jembatan.',
    ideas: [
      'Rajamu di depan pion yang tinggal selangkah. Masalahnya, raja yang keluar langsung dihujani skak.',
      'Usir raja lawan satu lajur lebih jauh dengan skak.',
      'Lalu taruh benteng di baris keempat. Di sanalah nanti dia menutup skak terakhir.',
    ],
    tasks: [
      {
        fen: '6K1/4k1P1/8/8/8/8/7r/5R2 w - - 0 1',
        ask: 'Bangun jembatannya.',
        hint: 'Skak dulu dari lajur e, lalu benteng naik ke baris keempat.',
        zone: 'a4 b4 c4 d4 e4 f4 g4 h4',
        line: 'Re1+ Kd7 Re4 Rh1 Kf7 Rf1+ Kg6 Rg1+ Kf6 Rf1+ Kg5 Rg1+ Rg4',
        notes: {
          0: 'Raja lawan harus menjauh satu lajur lagi.',
          2: 'Inilah fondasi jembatan. Gunanya baru terlihat di akhir.',
          4: 'Raja keluar, dan hujan skak dimulai.',
          8: 'Berjalanlah turun ke arah bentengmu.',
          12: 'Jembatan selesai. Skak tertutup dan pion berpromosi.',
        },
      },
      {
        fen: '3K4/3P1k2/8/8/8/8/2r5/4R3 w - - 0 1',
        ask: 'Gambaran cermin, dengan pion d.',
        hint: 'Urutannya sama: skak, benteng ke baris keempat, raja keluar, lalu tutup skaknya.',
        zone: 'a4 b4 c4 d4 e4 f4 g4 h4',
        line: 'Rf1+ Kg7 Rf4 Rc1 Ke7 Re1+ Kd6 Rd1+ Ke6 Re1+ Kd5 Rd1+ Rd4',
        notes: {
          0: 'Raja lawan terpotong di lajur g.',
          2: 'Benteng menunggu di baris keempat.',
          12: 'Jembatan selesai, dan pion d berpromosi.',
        },
      },
    ],
  },
  {
    slug: 'philidor',
    name: 'Posisi Philidor',
    group: 'perwira',
    summary: 'Bertahan dengan benteng melawan benteng dan pion. Kuncinya baris keenam, lalu skak dari belakang.',
    ideas: [
      'Taruh bentengmu di baris keenam. Raja lawan tidak bisa maju ke sana.',
      'Selama pion belum melangkah ke baris keenam, geser saja bentengmu di baris itu.',
      'Begitu pion maju, raja lawan kehilangan tempat berlindung. Turun ke baris pertama dan beri skak dari belakang tanpa henti.',
    ],
    tasks: [
      {
        fen: '4k3/R7/7r/3KP3/8/8/8/8 w - - 0 1',
        side: 'b',
        ask: 'Kamu Hitam dan kalah satu pion. Tahan remis.',
        hint: 'Tetap di baris keenam sampai pion melangkah ke e6. Setelah itu turun ke baris pertama.',
        zone: 'a6 b6 c6 d6 e6 f6 g6 h6',
        line: 'Rb7 Rg6 Ra7 Rh6 e6 Rh1 Kd6 Rd1+ Ke5 Re1+',
        notes: {
          1: 'Benteng tetap di baris keenam. Raja lawan tidak bisa lewat.',
          4: 'Pion maju. Baris keenam tidak perlu dijaga lagi, tetapi raja lawan mengancam ke d6.',
          5: 'Tepat waktu. Dari jauh, skak tidak bisa ditutup.',
          9: 'Raja lawan tidak punya tempat berlindung. Remis.',
        },
      },
      {
        fen: '3k4/7R/r7/3PK3/8/8/8/8 w - - 0 1',
        side: 'b',
        ask: 'Gambaran cermin, dan kali ini pion maju lebih cepat.',
        hint: 'Pertanyaannya selalu sama: apakah pion sudah di baris keenam?',
        zone: 'a6 b6 c6 d6 e6 f6 g6 h6',
        line: 'Rg7 Rb6 d6 Rb1 Ke6 Re1+ Kd5 Rd1+ Kc6 Rc1+',
        notes: {
          2: 'Pion sudah di baris keenam. Saatnya turun.',
          9: 'Skak terus-menerus. Remis.',
        },
      },
    ],
  },
  {
    slug: 'menteri-lawan-pion',
    name: 'Menteri lawan pion di baris ketujuh',
    group: 'perwira',
    summary: 'Pion lawan tinggal selangkah dari promosi. Menteri mendekat dengan zigzag, dan hampir selalu menang.',
    ideas: [
      'Beri skak zigzag sampai raja lawan terpaksa berdiri di depan pionnya sendiri.',
      'Setiap kali itu terjadi, pion terhenti dan kamu punya satu langkah gratis. Pakai untuk memajukan raja.',
      'Pion di lajur a, c, f, dan h adalah pengecualian. Kalau rajamu jauh, yang bertahan bisa lolos dengan pat.',
    ],
    tasks: [
      {
        fen: '8/8/8/8/8/K5Q1/3pk3/8 w - - 0 1',
        ask: 'Paksa raja lawan ke depan pionnya, lalu maju.',
        hint: 'Skak dari e5, d4, dan e4 mendorong raja lawan ke f2. Lalu Qd3 menyerang pionnya.',
        line: 'Qe5+ Kf2 Qd4+ Ke2 Qe4+ Kf2 Qd3 Ke1 Qe3+ Kd1 Kb3 Kc1 Qc3+ Kd1 Qe5 Kc1 Qa1#',
        notes: {
          6: 'Pion diserang. Raja lawan harus kembali menjaganya.',
          9: 'Raja lawan berdiri di depan pionnya sendiri. Sekarang kamu punya satu langkah gratis.',
          10: 'Raja maju. Kalau masih jauh, ulangi zigzagnya sampai raja tiba.',
          14: 'Langkah tenang yang menyiapkan mat.',
          16: 'Mat.',
        },
      },
      {
        fen: '8/8/8/3K4/1Q6/8/1kp5/8 b - - 0 1',
        ask: 'Kamu Hitam dengan pion c. Selamatkan partainya.',
        hint: 'Kamu tidak perlu menjaga pion. Lari ke pojok a1 dan tawarkan pionnya.',
        line: 'Ka1 Qa3+ Kb1 Qb3+ Ka1 Qxc2',
        notes: {
          1: 'Skak dari a3.',
          4: 'Inti triknya. Kalau menteri mengambil pion, kamu tidak punya langkah.',
          5: 'Pat. Lawan tidak mendapat apa-apa.',
        },
      },
    ],
  },
];

/** Untuk setiap langkah pemain di varian teknik: langkah lain yang juga menjaga hasilnya. */
export const ALSO = LINES as Record<string, (string[] | null)[]>;

export const taskId = (lesson: EndgameLesson, index: number) => `${lesson.slug}/${index + 1}`;
export const TASK_COUNT = ENDGAMES.reduce((sum, lesson) => sum + lesson.tasks.length, 0);
