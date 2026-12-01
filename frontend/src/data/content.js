export const content = {
  brand: {
    name: 'POLISOCCER',
    fullName: 'POLITEKNIK NEGERI LAMPUNG',
    tagline: 'Sistem Informasi Pengelolaan & Reservasi Lapangan Mini Soccer',
  },
  announcement: {
    text: 'Reservasi Online Mini Soccer Polinela.',
    linkText: 'Lihat Jadwal ->',
    linkHref: '#jadwal'
  },
  nav: {
    items: [
      { id: 'tentang', label: 'TENTANG', href: '#tentang' },
      { id: 'tarif', label: 'TARIF SEWA', href: '#tarif' },
      { id: 'jadwal', label: 'JADWAL & KETERSEDIAAN', href: '#jadwal' },
      { id: 'berita', label: 'BERITA & PENGUMUMAN', href: '#berita' },
    ],
    tarifsDropdown: [
      {
        id: 'mahasiswa',
        title: 'MAHASISWA POLINELA',
        badge: 'TARIF MAHASISWA',
        desc: 'Tarif sewa Rp100.000 / jam bagi mahasiswa aktif Polinela dengan verifikasi Kartu Tanda Mahasiswa (KTM).',
        price: 'Rp100.000 / jam',
      },
      {
        id: 'karyawan',
        title: 'DOSEN & KARYAWAN',
        badge: 'TARIF KARYAWAN',
        desc: 'Tarif sewa Rp120.000 / jam bagi dosen dan tenaga kependidikan Polinela dengan verifikasi ID Card/KTA.',
        price: 'Rp120.000 / jam',
      },
      {
        id: 'umum',
        title: 'MASYARAKAT UMUM',
        badge: 'TARIF UMUM',
        desc: 'Tarif sewa reguler Rp150.000 / jam untuk masyarakat dan komunitas umum.',
        price: 'Rp150.000 / jam',
      },
    ],
  },
  hero: {
    badge: 'MINI SOCCER POLINELA',
    headline: {
      part1: 'Reservasi Lapangan',
      part2: 'Mini Soccer Polinela',
    },
    subheading: 'Cek jadwal real-time, pesan langsung tanpa antre, bayar praktis via QRIS.',
    ctaPrimary: 'Pesan Jadwal',
    ctaSecondary: 'Lihat Tarif',
    facilitiesMarquee: [
      'RUMPUT SINTETIS STANDAR',
      'LAMPU MALAM LED',
      'RUANG GANTI',
      'ANTI-BENTROK OTOMATIS',
      'BAYAR QRIS',
      'STRUK QR & WHATSAPP',
      'BOLA & ROMPI',
      'PARKIR POLINELA',
    ],
  },
  about: {
    label: 'ALUR RESERVASI',
    title: 'Cara Pesan Lapangan',
    steps: [
      {
        num: '01',
        title: 'PILIH TANGGAL & JAM',
        desc: 'Pilih tanggal di kalender untuk melihat dan memilih jam yang tersedia.',
      },
      {
        num: '02',
        title: 'UMUM / CIVITAS POLINELA',
        desc: 'Umum langsung pesan tanpa akun. Mahasiswa/Karyawan login pakai email kampus.',
      },
      {
        num: '03',
        title: 'KUNCI SLOT OTOMATIS',
        desc: 'Slot jam terkunci otomatis saat masuk ke halaman pembayaran.',
      },
      {
        num: '04',
        title: 'BAYAR DP / LUNAS QRIS',
        desc: 'Bayar DP 50% atau Lunas 100% via QRIS lalu unggah bukti bayar.',
      },
      {
        num: '05',
        title: 'KONFIRMASI WHATSAPP',
        desc: 'Kirim konfirmasi otomatis ke WA Admin untuk verifikasi jadwal.',
      },
      {
        num: '06',
        title: 'SCAN QR & MAIN',
        desc: 'Tunjukkan struk QR ke petugas saat tiba di lapangan.',
      },
    ],
  },
  pricing: {
    label: 'TARIF SEWA',
    title: 'Tarif Lapangan Per Jam',
    subheading: 'Pilih kategori Umum, Mahasiswa, atau Karyawan Polinela.',
    tiers: [
      {
        category: 'umum',
        name: 'Tarif Umum',
        pricePerHour: 150000,
        features: [
          'Tarif reguler untuk masyarakat umum',
          'Pemesanan langsung melalui website',
          'Pilihan pembayaran DP 50% atau Lunas',
          'Termasuk fasilitas bola & rompi latihan',
          'Pencahayaan operasional malam hari',
        ],
        ctaText: 'PESAN TARIF UMUM',
      },
      {
        category: 'mahasiswa',
        name: 'Tarif Mahasiswa',
        pricePerHour: 100000,
        features: [
          'Tarif khusus mahasiswa aktif Polinela',
          'Wajib melampirkan foto KTM aktif',
          'Pilihan pembayaran DP 50% atau Lunas',
          'Termasuk fasilitas bola & rompi latihan',
          'Pencahayaan operasional malam hari',
        ],
        ctaText: 'PESAN TARIF MAHASISWA',
      },
      {
        category: 'karyawan',
        name: 'Tarif Karyawan',
        pricePerHour: 120000,
        features: [
          'Tarif khusus dosen & karyawan Polinela',
          'Wajib melampirkan foto ID Card / KTA',
          'Pilihan pembayaran DP 50% atau Lunas',
          'Termasuk fasilitas bola & rompi latihan',
          'Pencahayaan operasional malam hari',
        ],
        ctaText: 'PESAN TARIF KARYAWAN',
      },
    ],
  },
  cta: {
    heading: 'Ingin Menggunakan Lapangan Mini Soccer Polinela?',
    subheading: 'Periksa ketersediaan jadwal secara real-time dan lakukan pemesanan online dengan mudah tanpa harus datang langsung ke lokasi.',
  },
  footer: {
    institution: 'Politeknik Negeri Lampung',
    department: 'Jurusan Teknologi Informasi — Program Studi Manajemen Informatika',
    address: 'Jl. Soekarno Hatta No. 10, Rajabasa, Bandar Lampung, Lampung 35144',
    hours: 'Operasional Lapangan: Setiap Hari 06:00 - 24:00 WIB',
    whatsapp: '+62 821-8899-7766',
    email: 'minisoccer@polinela.ac.id',
    copyright: '© 2026 POLITEKNIK NEGERI LAMPUNG. PROYEK MANDIRI MANAJEMEN INFORMATIKA.',
  },
};
