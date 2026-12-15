# Laporan Hasil Pengujian Otomatis Terpadu (Mini Soccer Polinela Enterprise 15 Tabel)

- Waktu Uji: 2026-12-15T10:42:42.418Z
- Status Basis Data Live: Offline (Uji Unit, Keamanan, SQLi, AI 20-Q & Kontrak API Dijalankan)
- Total Kasus Uji: **15/15 LULUS** (0 gagal)

| No | Kelompok | Kasus Uji | Status | Catatan |
|---|---|---|---|---|
| 1 | Security | Kebijakan sandi menolak daftar kata sandi umum (Fitur 04) | LULUS | Kata sandi terlalu umum dan termasuk daftar larangan. Gunakan kombinasi yang lebih unik. |
| 2 | Security | Enkripsi & dekripsi AES-256-GCM kolom PII (Fitur 143) | LULUS | - |
| 3 | Security | Penyamaran nomor WA & identitas pada tampilan/ekspor (Fitur 149) | LULUS | - |
| 4 | Security | Verifikasi tanda tangan HMAC-SHA256 webhook sah vs palsu (Fitur 98 & 132) | LULUS | - |
| 5 | Audit | Rantai hash SHA-256 mendeteksi modifikasi baris log (Fitur 109) | LULUS | - |
| 6 | SQLi | Pemindaian kode statis bebas penyambungan req.* pada query SQL (Fitur 142) | LULUS | 0 temuan |
| 7 | SQLi | 5 payload serangan SQLi diblokir penjaga SQL baca-saja (Fitur 12 & 120) | LULUS | - |
| 8 | AI | Benchmark evaluasi 20 pertanyaan AI lulus >= 95% (Fitur 127) | LULUS | 20/20 (100%) |
| 9 | AI | Masking PII sebelum kirim AI & pemulihan pada jawaban (Fitur 125) | LULUS | - |
| 10 | API Contract | Endpoint /api/v1/health & /api/v2/health aktif berdampingan (Fitur 138 & 139) | LULUS | - |
| 11 | API Contract | OpenAPI 3.0 (/api-docs.json & /api-docs) dan header CSP aktif (Fitur 131 & 141) | LULUS | - |
| 12 | Security | Endpoint /auth/csrf-token menerbitkan cookie & token CSRF (Fitur 140) | LULUS | - |
| 13 | Security | Permintaan mutasi tanpa header X-CSRF-Token ditolak 403 (Fitur 140) | LULUS | - |
| 14 | RBAC | Akses langsung endpoint RBAC tanpa token ditolak 401 (Fitur 16) | LULUS | - |
| 15 | Webhook | Webhook pembayaran dengan tanda tangan HMAC palsu ditolak 401 (Fitur 98) | LULUS | - |
