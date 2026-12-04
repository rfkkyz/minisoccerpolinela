const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const { v4: uuidv4 } = require('uuid');
const bcrypt = require('bcryptjs');
const { sequelize, User } = require('../models');

async function run() {
  try {
    await sequelize.authenticate();
    console.log('DB connected.');

    // 1. Create booking_members table if not exists & align collation with bookings table
    await sequelize.query(`
      CREATE TABLE IF NOT EXISTS booking_members (
        id VARCHAR(36) NOT NULL PRIMARY KEY,
        booking_id VARCHAR(36) NOT NULL,
        user_id VARCHAR(36) NULL,
        member_name VARCHAR(150) NULL,
        identity_number VARCHAR(60) NULL,
        role_in_team ENUM('leader', 'member') NOT NULL DEFAULT 'member',
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_bm_booking (booking_id),
        INDEX idx_bm_user (user_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);
    const [bmCols] = await sequelize.query(`SHOW COLUMNS FROM booking_members`);
    const bmColNames = new Set(bmCols.map(c => c.Field));
    await sequelize.query(`ALTER TABLE booking_members MODIFY COLUMN user_id VARCHAR(36) NULL`);
    if (!bmColNames.has('member_name')) {
      await sequelize.query(`ALTER TABLE booking_members ADD COLUMN member_name VARCHAR(150) NULL AFTER user_id`);
      console.log('Added booking_members.member_name');
    }
    if (!bmColNames.has('identity_number')) {
      await sequelize.query(`ALTER TABLE booking_members ADD COLUMN identity_number VARCHAR(60) NULL AFTER member_name`);
      console.log('Added booking_members.identity_number');
    }
    const [tblStats] = await sequelize.query("SHOW TABLE STATUS WHERE Name = 'bookings'");
    const bookingsCollation = tblStats?.[0]?.Collation || 'utf8mb4_unicode_ci';
    await sequelize.query(`ALTER TABLE booking_members CONVERT TO CHARACTER SET utf8mb4 COLLATE ${bookingsCollation}`);
    console.log('booking_members table ready with collation:', bookingsCollation);

    // 2. Add settlement columns to bookings if missing
    const [cols] = await sequelize.query(`SHOW COLUMNS FROM bookings`);
    const colNames = new Set(cols.map(c => c.Field));

    if (!colNames.has('settlement_method')) {
      await sequelize.query(`ALTER TABLE bookings ADD COLUMN settlement_method VARCHAR(30) NULL`);
      console.log('Added bookings.settlement_method');
    }
    if (!colNames.has('settled_by')) {
      await sequelize.query(`ALTER TABLE bookings ADD COLUMN settled_by VARCHAR(36) NULL`);
      console.log('Added bookings.settled_by');
    }
    if (!colNames.has('settled_at')) {
      await sequelize.query(`ALTER TABLE bookings ADD COLUMN settled_at DATETIME NULL`);
      console.log('Added bookings.settled_at');
    }

    // 3. Seed 4 extra demo Mahasiswa & 4 extra demo Karyawan accounts so 5-member invite can be tested immediately
    const salt = await bcrypt.genSalt(12);
    const passHash = await bcrypt.hash('User12345', salt);

    const demoTeammates = [
      { full_name: 'Ahmad Rizky Pratama', email: 'mhs2@student.polinela.ac.id', phone: '081270010002', category: 'mahasiswa', identity_number: '22753002' },
      { full_name: 'Bagas Saputra', email: 'mhs3@student.polinela.ac.id', phone: '081270010003', category: 'mahasiswa', identity_number: '22753003' },
      { full_name: 'Dimas Aditya Putra', email: 'mhs4@student.polinela.ac.id', phone: '081270010004', category: 'mahasiswa', identity_number: '22753004' },
      { full_name: 'Fajar Nugroho', email: 'mhs5@student.polinela.ac.id', phone: '081270010005', category: 'mahasiswa', identity_number: '22753005' },
      { full_name: 'Budi Santoso, M.Kom.', email: 'kar2@polinela.ac.id', phone: '081270020002', category: 'karyawan', identity_number: '198805120002' },
      { full_name: 'Hendra Wijaya, S.T.', email: 'kar3@polinela.ac.id', phone: '081270020003', category: 'karyawan', identity_number: '198703150003' },
      { full_name: 'Agus Setiawan, M.T.', email: 'kar4@polinela.ac.id', phone: '081270020004', category: 'karyawan', identity_number: '198611200004' },
      { full_name: 'Dedi Kurniawan, S.Kom.', email: 'kar5@polinela.ac.id', phone: '081270020005', category: 'karyawan', identity_number: '199002100005' },
    ];

    for (const u of demoTeammates) {
      const exists = await User.findOne({ where: { email: u.email } });
      if (!exists) {
        await User.create({
          id: uuidv4(),
          full_name: u.full_name,
          email: u.email,
          phone: u.phone,
          password: passHash,
          role: 'user',
          is_active: true,
          category: u.category,
          identity_number: u.identity_number,
          identity_status: 'verified',
          identity_verified_at: new Date(),
        });
        console.log('Seeded demo teammate:', u.email);
      }
    }

    // Also ensure main demo mahasiswa/karyawan have verified status & identity_number
    await sequelize.query(`
      UPDATE users
      SET identity_status = 'verified',
          identity_number = COALESCE(NULLIF(identity_number, ''), '22753001'),
          identity_verified_at = COALESCE(identity_verified_at, NOW())
      WHERE email = 'mahasiswa@polinela.ac.id'
    `);
    await sequelize.query(`
      UPDATE users
      SET identity_status = 'verified',
          identity_number = COALESCE(NULLIF(identity_number, ''), '198901010001'),
          identity_verified_at = COALESCE(identity_verified_at, NOW())
      WHERE email = 'karyawan@polinela.ac.id'
    `);

    console.log('Migration & demo civitas seed completed!');
    process.exit(0);
  } catch (err) {
    console.error('Migration failed:', err);
    process.exit(1);
  }
}

run();
