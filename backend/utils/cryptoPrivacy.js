/**
 * Enterprise Cryptography, PII Encryption (AES-256-GCM), Masking, Password Policy,
 * Webhook HMAC Signing, and Audit Hash Chain Utilities (Fitur 04, 98, 109, 125, 132, 143, 149)
 */
const crypto = require('crypto');

const COMMON_WEAK_PASSWORDS = new Set([
  'password', 'password123', '12345678', '123456789', 'qwerty123',
  'admin123', 'admin1234', 'polinela123', 'polisoccer123', 'minisoccer123',
  'rahasia123', 'indonesia123', 'abc12345', 'letmein123', 'welcome123'
]);

function getEncryptionKeyBuffer() {
  const raw = process.env.DATA_ENCRYPTION_KEY || process.env.JWT_SECRET || 'polisoccer_enterprise_aes_key_32b';
  return crypto.createHash('sha256').update(String(raw)).digest();
}

function getWebhookSecret() {
  return process.env.WEBHOOK_HMAC_SECRET || process.env.JWT_SECRET || 'polisoccer_webhook_hmac_secret';
}

// Fitur 04: Kebijakan kata sandi kuat + daftar larangan kata sandi umum
function validateEnterprisePassword(password) {
  const pwd = String(password || '');
  if (pwd.length < 8) {
    return 'Kata sandi minimal 8 karakter.';
  }
  if (!/[A-Za-z]/.test(pwd) || !/[0-9]/.test(pwd)) {
    return 'Kata sandi harus mengandung kombinasi huruf dan angka.';
  }
  if (COMMON_WEAK_PASSWORDS.has(pwd.toLowerCase().trim())) {
    return 'Kata sandi terlalu umum dan termasuk daftar larangan. Gunakan kombinasi yang lebih unik.';
  }
  return null;
}

// Fitur 143: Enkripsi kolom data pribadi AES-256-GCM (kunci terpisah di .env)
function encryptPii(plaintext) {
  if (plaintext === null || plaintext === undefined || String(plaintext).trim() === '') return null;
  const key = getEncryptionKeyBuffer();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(String(plaintext), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

function decryptPii(ciphertext) {
  if (!ciphertext || typeof ciphertext !== 'string' || !ciphertext.startsWith('v1:')) return ciphertext;
  try {
    const [, ivHex, tagHex, dataHex] = ciphertext.split(':');
    const key = getEncryptionKeyBuffer();
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}

// Fitur 149: Penyamaran data pada tampilan & ekspor
function maskPhone(phone) {
  const s = String(phone || '').trim();
  if (s.length <= 6) return '***';
  return `${s.slice(0, 4)}****${s.slice(-3)}`;
}

function maskIdentity(idNum) {
  const s = String(idNum || '').trim();
  if (!s) return '-';
  if (s.length <= 4) return '****';
  return `${s.slice(0, 2)}${'*'.repeat(Math.max(2, s.length - 4))}${s.slice(-2)}`;
}

function maskEmail(email) {
  const s = String(email || '').trim();
  const [local, domain] = s.split('@');
  if (!domain) return '***';
  return `${local.slice(0, 2)}***@${domain}`;
}

// Fitur 125: Penyamaran data sensitif sebelum dikirim ke layanan AI & pemulihan pada jawaban
function maskSensitivePrompt(promptText, contextUser = null) {
  let masked = String(promptText || '');
  const map = new Map();
  let counter = 1;

  const register = (original, label) => {
    const clean = String(original || '').trim();
    if (!clean || clean.length < 3) return;
    if (!map.has(clean)) {
      const token = `[${label}_${counter++}]`;
      map.set(clean, token);
    }
    const token = map.get(clean);
    const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    masked = masked.replace(new RegExp(escaped, 'gi'), token);
  };

  if (contextUser) {
    if (contextUser.full_name) register(contextUser.full_name, 'NAMA');
    if (contextUser.phone) register(contextUser.phone, 'WA');
    if (contextUser.identity_number) register(contextUser.identity_number, 'NPM_NIP');
    if (contextUser.email) register(contextUser.email, 'EMAIL');
  }

  // Mask pola nomor WA, NPM/NIP, dan surel generik dalam prompt
  masked = masked.replace(/\b(628|08)[0-9]{8,12}\b/g, (m) => {
    if (!map.has(m)) map.set(m, `[WA_${counter++}]`);
    return map.get(m);
  });
  masked = masked.replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, (m) => {
    if (!map.has(m)) map.set(m, `[EMAIL_${counter++}]`);
    return map.get(m);
  });
  masked = masked.replace(/\b[0-9]{8,18}\b/g, (m) => {
    if (!map.has(m)) map.set(m, `[ID_${counter++}]`);
    return map.get(m);
  });

  const reverseMap = {};
  for (const [orig, tok] of map.entries()) reverseMap[tok] = orig;
  return { maskedText: masked, reverseMap, redactedCount: map.size };
}

function unmaskAiResponse(responseText, reverseMap = {}) {
  let restored = String(responseText || '');
  for (const [tok, orig] of Object.entries(reverseMap || {})) {
    const escaped = tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    restored = restored.replace(new RegExp(escaped, 'g'), orig);
  }
  return restored;
}

// Fitur 98 & 132: Tanda tangan HMAC-SHA256 untuk webhook masuk & keluar
function signHmacPayload(payloadObj) {
  const body = typeof payloadObj === 'string' ? payloadObj : JSON.stringify(payloadObj);
  return crypto.createHmac('sha256', getWebhookSecret()).update(body).digest('hex');
}

function verifyHmacSignature(payloadObj, providedSig) {
  if (!providedSig) return false;
  const expected = signHmacPayload(payloadObj);
  try {
    const a = Buffer.from(String(providedSig).trim(), 'hex');
    const b = Buffer.from(expected, 'hex');
    return a.length > 0 && a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

function sha256Hex(val) {
  return crypto.createHash('sha256').update(String(val || '')).digest('hex');
}

// Fitur 109: Hitung ulang hash berantai SHA-256 untuk deteksi modifikasi log
function computeLogRowHash(prevHash, row) {
  const dt = row.created_at instanceof Date
    ? row.created_at.toISOString().replace('T', ' ').slice(0, 19)
    : String(row.created_at || '').replace('T', ' ').slice(0, 19);
  const oldStr = row.old_values ? (typeof row.old_values === 'string' ? row.old_values : JSON.stringify(row.old_values)) : '';
  const newStr = row.new_values ? (typeof row.new_values === 'string' ? row.new_values : JSON.stringify(row.new_values)) : '';
  const raw = [
    prevHash,
    row.actor_id || 'SYSTEM',
    row.actor_role || 'system',
    row.log_category || 'activity',
    row.action || '',
    row.entity_type || '',
    row.entity_id || '',
    oldStr,
    newStr,
    dt
  ].join('|');
  return crypto.createHash('sha256').update(raw).digest('hex');
}

module.exports = {
  COMMON_WEAK_PASSWORDS,
  validateEnterprisePassword,
  encryptPii,
  decryptPii,
  maskPhone,
  maskIdentity,
  maskEmail,
  maskSensitivePrompt,
  unmaskAiResponse,
  signHmacPayload,
  verifyHmacSignature,
  sha256Hex,
  computeLogRowHash
};
