const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const FinancialLedger = sequelize.define('FinancialLedger', {
  id: {
    type: DataTypes.BIGINT,
    primaryKey: true,
    autoIncrement: true
  },
  entry_type: {
    type: DataTypes.ENUM('mutation', 'reversal', 'daily_summary', 'period_close'),
    allowNull: false,
    defaultValue: 'mutation'
  },
  booking_id: {
    type: DataTypes.STRING(36),
    allowNull: true
  },
  booking_code: {
    type: DataTypes.STRING(50),
    allowNull: true
  },
  period_code: {
    type: DataTypes.STRING(20),
    allowNull: false
  },
  payment_channel: {
    type: DataTypes.ENUM('qris', 'tunai', 'webhook_sim', 'system'),
    allowNull: false,
    defaultValue: 'qris'
  },
  tariff_tier: {
    type: DataTypes.ENUM('umum', 'mahasiswa', 'karyawan', 'all'),
    allowNull: false,
    defaultValue: 'umum'
  },
  direction: {
    type: DataTypes.ENUM('credit', 'debit', 'summary'),
    allowNull: false,
    defaultValue: 'credit'
  },
  amount: {
    type: DataTypes.DECIMAL(14, 2),
    allowNull: false,
    defaultValue: 0
  },
  running_balance: {
    type: DataTypes.DECIMAL(14, 2),
    allowNull: false,
    defaultValue: 0
  },
  hours_total: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  },
  tx_count: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 1
  },
  is_period_locked: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false
  },
  reference_ledger_id: {
    type: DataTypes.BIGINT,
    allowNull: true
  },
  note: {
    type: DataTypes.STRING(255),
    allowNull: true
  },
  created_by: {
    type: DataTypes.STRING(36),
    allowNull: true
  },
  created_at: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW
  }
}, {
  tableName: 'financial_ledger',
  timestamps: false
});

module.exports = FinancialLedger;
