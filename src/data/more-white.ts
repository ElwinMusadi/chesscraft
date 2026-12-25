import type { OpeningSource } from '../domain/types';

export const MORE_WHITE_OPENINGS: OpeningSource[] = [
  {
    slug: 'skotlandia',
    name: 'Pembukaan Skotlandia',
    side: 'w',
    level: 'menengah',
    signature: '1. e4 e5 2. Nf3 Nc6 3. d4 exd4 4. Nxd4',
    summary: 'Buka pusat di langkah ketiga dan ajak lawan bermain terbuka sebelum teorinya sempat dipakai.',
    ideas: [
      'Kuda d4 berdiri di tengah dan sulit diusir tanpa kelemahan.',
      'Tukar di c6 merusak pion Hitam, lalu e5 mengusir kuda.',
      'Pion e4 memberi ruang, jadi kembangkan perwira sebelum menyerang.',
    ],
    lines: [
      {
        id: 'mieses',
        name: 'Varian Mieses',
        summary: 'Tukar kuda, dorong e5, dan hadapi komplikasi di lajur e.',
        pgn: `1. e4 e5 2. Nf3 Nc6 3. d4 {Pukul pusat sekarang juga.} exd4 4. Nxd4 Nf6 5. Nxc6 {Buat pion ganda sebelum mendorong e5.} bxc6 6. e5 {Usir kuda.} Qe7 7. Qe2 {Pion e5 terlindungi, meski menteri menutup gajah.} Nd5 8. c4 {Tanyai kuda itu.} Ba6 9. b3 {Jaga c4 dan siapkan Bb2.} g6 10. f4 {Topang e5 dan ambil ruang.}`,
      },
      {
        id: 'klasik',
        name: 'Varian Klasik',
        summary: 'Hitam menekan d4 dengan gajah dan menteri.',
        pgn: `1. e4 e5 2. Nf3 Nc6 3. d4 exd4 4. Nxd4 Bc5 5. Be3 {Topang kuda dan tawarkan ancaman Nxc6.} Qf6 6. c3 {Penjaga tambahan untuk d4.} Nge7 7. Bc4 {Awasi f7.} O-O 8. O-O Bb6 9. Na3 {Kuda menuju c2 atau b5 tanpa menutup pion c.}`,
      },
      {
        id: 'steinitz',
        name: 'Menteri dini ke h4',
        summary: 'Hitam mengejar pion e4, Putih mengejar raja.',
        pgn: `1. e4 e5 2. Nf3 Nc6 3. d4 exd4 4. Nxd4 Qh4 {Rakus, dan bisa dihukum.} 5. Nc3 {Kembangkan sambil menjaga e4.} Bb4 6. Be2 {Relakan pion demi tempo.} Qxe4 7. Nb5 {Serang c7.} Bxc3+ 8. bxc3 Kd8 {Hitam kehilangan rokade.} 9. O-O {Pasangan gajah dan raja Hitam di tengah sepadan dengan satu pion.}`,
      },
      {
        id: 'tukar-d4',
        name: 'Hitam menukar di d4',
        summary: 'Menteri Putih berdiri bebas di tengah.',
        pgn: `1. e4 e5 2. Nf3 Nc6 3. d4 exd4 4. Nxd4 Nxd4 5. Qxd4 {Tanpa kuda c6, menteri sulit diusir.} d6 6. Nc3 {Kuasai d5.} Nf6 7. Bg5 {Ikat kuda pada menteri.} Be7 8. O-O-O {Benteng langsung menekan d6.} O-O 9. f4 {Siapkan e5.}`,
      },
    ],
  },
  {
    slug: 'catalan',
    name: 'Pembukaan Catalan',
    side: 'w',
    level: 'lanjut',
    signature: '1. d4 Nf6 2. c4 e6 3. g3',
    summary: 'Gajah g2 menekan sayap menteri sepanjang permainan. Tenang di permukaan, tetapi tekanannya lama.',
    ideas: [
      'Gajah g2 menjadi alasan utama memilih pembukaan ini.',
      'Pion c4 biasanya direbut kembali dengan Qc2 atau Qa4.',
      'Dorongan e4 membuka diagonal pada saat semua perwira siap.',
    ],
    lines: [
      {
        id: 'terbuka',
        name: 'Catalan Terbuka',
        summary: 'Hitam mengambil c4, Putih merebutnya kembali dengan sabar.',
        pgn: `1. d4 Nf6 2. c4 e6 3. g3 {Gajah akan ke g2.} d5 4. Bg2 dxc4 5. Nf3 {Kembangkan dulu, pion c4 tidak lari.} Be7 6. O-O O-O 7. Qc2 {Mulai menagih pion.} a6 8. a4 {Cegah ...b5.} Bd7 9. Qxc4 {Pion kembali.} Bc6 10. Bg5 {Siap menukar kuda yang menjaga e4 dan d5.}`,
      },
      {
        id: 'tertutup',
        name: 'Catalan Tertutup',
        summary: 'Hitam menahan pusat, Putih menyiapkan e4.',
        pgn: `1. d4 Nf6 2. c4 e6 3. g3 d5 4. Bg2 Be7 5. Nf3 O-O 6. O-O Nbd7 7. Qc2 {Jaga c4 dan dukung e4.} c6 8. Nbd2 {Kuda ikut menopang e4.} b6 9. e4 {Terobosan yang ditunggu.} Bb7 10. e5 {Ambil ruang di sayap raja.}`,
      },
      {
        id: 'skak-b4',
        name: 'Skak di b4',
        summary: 'Hitam memancing gajah ke d2.',
        pgn: `1. d4 Nf6 2. c4 e6 3. g3 Bb4+ 4. Bd2 {Blok sederhana.} Be7 {Gajah d2 kini kurang nyaman.} 5. Bg2 d5 6. Nf3 O-O 7. O-O c6 8. Qc2 {Jaga c4.} b6 9. Rd1 {Benteng berdiri di belakang pusat.}`,
      },
      {
        id: 'benoni',
        name: 'Hitam membalas ...c5',
        summary: 'Struktur Benoni dengan gajah g2.',
        pgn: `1. d4 Nf6 2. c4 e6 3. g3 c5 4. d5 {Ambil ruang.} exd5 5. cxd5 d6 6. Nc3 {Topang d5.} g6 7. Bg2 Bg7 8. Nf3 O-O 9. O-O {Raja aman. Berikutnya Nd2 lalu Nc4 menekan d6.}`,
      },
    ],
  },
  {
    slug: 'inggris',
    name: 'Pembukaan Inggris',
    side: 'w',
    level: 'menengah',
    signature: '1. c4 e5 2. Nc3',
    summary: 'Kuasai d5 dari samping dan tentukan struktur pusat belakangan.',
    ideas: [
      'Pion c4, kuda c3, dan gajah g2 sama-sama mengawasi d5.',
      'Melawan ...e5, permainan mirip Sisilia dengan satu tempo lebih.',
      'Pusat bisa dibuka dengan d4 kalau Hitam lambat.',
    ],
    lines: [
      {
        id: 'sisilia-terbalik',
        name: 'Sisilia Terbalik',
        summary: 'Hitam membuka pusat dengan ...d5.',
        pgn: `1. c4 {Awasi d5 dari samping.} e5 2. Nc3 Nf6 3. g3 {Gajah ke g2 menambah tekanan.} d5 4. cxd5 Nxd5 5. Bg2 {Langsung menyerang kuda d5.} Nb6 6. Nf3 Nc6 7. O-O Be7 8. d3 {Buka jalan gajah c1.} O-O 9. a3 {Menyiapkan b4 dan ekspansi sayap menteri.}`,
      },
      {
        id: 'botvinnik',
        name: 'Susunan Botvinnik',
        summary: 'Pion c4 dan e4 mengunci d5.',
        pgn: `1. c4 e5 2. Nc3 Nc6 3. g3 g6 4. Bg2 Bg7 5. e4 {Kunci d5 dengan dua pion.} d6 6. Nge2 {Biarkan pion f bebas.} f5 7. d3 Nf6 8. O-O O-O 9. Nd5 {Kuda menempati petak kuncinya.}`,
      },
      {
        id: 'simetri',
        name: 'Varian Simetri',
        summary: 'Hitam meniru, Putih membuka pusat lebih dulu.',
        pgn: `1. c4 c5 2. Nc3 Nc6 3. g3 g6 4. Bg2 Bg7 5. Nf3 Nf6 6. O-O O-O 7. d4 {Manfaatkan satu tempo lebih.} cxd4 8. Nxd4 Nxd4 9. Qxd4 {Menteri kuat di tengah.} d6 10. Qd3 {Mundur sebelum gajah g7 menyerang dengan bukaan.}`,
      },
      {
        id: 'mikenas',
        name: 'Serangan Mikenas',
        summary: 'Putih mendorong e4 lalu e5 dengan cepat.',
        pgn: `1. c4 Nf6 2. Nc3 e6 3. e4 {Ambil pusat sebelum ...Bb4 mengganggu.} d5 4. e5 {Usir kuda.} d4 5. exf6 dxc3 6. bxc3 {Pusat Putih menguat.} Qxf6 7. d4 e5 8. Nf3 {Kembangkan sambil menyerang e5.} exd4 9. Bg5 {Kejar menteri.} Qe6+ 10. Be2 {Putih unggul perkembangan.}`,
      },
    ],
  },
];
