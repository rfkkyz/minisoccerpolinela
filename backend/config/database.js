const { Sequelize } = require('sequelize');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const ENV = process.env.NODE_ENV || 'development';

// Pemisahan lingkungan development, test, dan production (Fitur 162)
const DB_NAME =
  ENV === 'test'
    ? (process.env.DB_NAME_TEST || 'polisoccer_test')
    : ENV === 'production'
      ? (process.env.DB_NAME_PROD || process.env.DB_NAME || 'polisoccer_db')
      : (process.env.DB_NAME || 'polisoccer_db');

const DB_HOST = process.env.DB_HOST || '127.0.0.1';
const DB_PORT = Number(process.env.DB_PORT) || 3306;
const DB_USER = process.env.DB_APP_USER || process.env.DB_USER || 'root';
const DB_PASS = process.env.DB_APP_PASS !== undefined
  ? process.env.DB_APP_PASS
  : (process.env.DB_PASS !== undefined ? process.env.DB_PASS : '');

const baseOptions = {
  host: DB_HOST,
  port: DB_PORT,
  dialect: 'mysql',
  logging: ENV === 'development' && process.env.DB_LOG === 'true' ? console.log : false,
  pool: { max: 15, min: 0, acquire: 30000, idle: 10000 },
  timezone: '+07:00',
  define: {
    timestamps: false,
    freezeTableName: true,
    underscored: true
  }
};

// Koneksi utama aplikasi (akun hak minimum `polisoccer_app` bila disetel di .env - Fitur 19 & 58)
const sequelize = new Sequelize(DB_NAME, DB_USER, DB_PASS, baseOptions);

// Koneksi khusus baca-saja untuk SQL VIEW laporan & Text-to-SQL AI (`polisoccer_readonly` - Fitur 19, 111, 120)
const readonlySequelize = process.env.DB_READONLY_USER
  ? new Sequelize(DB_NAME, process.env.DB_READONLY_USER, process.env.DB_READONLY_PASS || '', {
      ...baseOptions,
      pool: { max: 8, min: 0, acquire: 20000, idle: 10000 }
    })
  : sequelize;

sequelize.readonlySequelize = readonlySequelize;
sequelize.targetDbName = DB_NAME;

module.exports = sequelize;
