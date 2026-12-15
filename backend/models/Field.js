const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Field = sequelize.define('Field', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  nama: {
    type: DataTypes.STRING(100),
    allowNull: true
  },
  name: {
    type: DataTypes.STRING(150),
    allowNull: true
  },
  jenis_rumput: {
    type: DataTypes.STRING(100),
    allowNull: true
  },
  price_umum: {
    type: DataTypes.DECIMAL(12, 0),
    allowNull: false,
    defaultValue: 150000
  },
  price_mahasiswa: {
    type: DataTypes.DECIMAL(12, 0),
    allowNull: false,
    defaultValue: 100000
  },
  price_karyawan: {
    type: DataTypes.DECIMAL(12, 0),
    allowNull: false,
    defaultValue: 120000
  },
  price_umum_malam: {
    type: DataTypes.DECIMAL(12, 0),
    allowNull: false,
    defaultValue: 200000
  },
  price_mahasiswa_malam: {
    type: DataTypes.DECIMAL(12, 0),
    allowNull: false,
    defaultValue: 135000
  },
  price_karyawan_malam: {
    type: DataTypes.DECIMAL(12, 0),
    allowNull: false,
    defaultValue: 160000
  },
  day_start_hour: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 6
  },
  night_start_hour: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 15
  },
  close_hour: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 24
  },
  qris_image_path: {
    type: DataTypes.STRING(255),
    allowNull: true,
    defaultValue: null
  },
  admin_whatsapp: {
    type: DataTypes.STRING(30),
    allowNull: true,
    defaultValue: '6285832303702'
  },
  discount_active: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false
  },
  discount_percent: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  },
  discount_amount: {
    type: DataTypes.DECIMAL(12, 0),
    allowNull: false,
    defaultValue: 0
  },
  discount_label: {
    type: DataTypes.STRING(100),
    allowNull: true,
    defaultValue: null
  },
  status: {
    type: DataTypes.STRING(20),
    allowNull: false,
    defaultValue: 'active'
  },
  version_no: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 1
  },
  version_history: {
    type: DataTypes.JSON,
    allowNull: true
  },
  promo_start_date: {
    type: DataTypes.DATEONLY,
    allowNull: true
  },
  promo_end_date: {
    type: DataTypes.DATEONLY,
    allowNull: true
  },
  promo_quota: {
    type: DataTypes.INTEGER,
    allowNull: true
  },
  promo_used: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  },
  deleted_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  created_at: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW
  }
}, {
  tableName: 'fields',
  timestamps: false
});

module.exports = Field;
