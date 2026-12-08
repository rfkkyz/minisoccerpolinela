const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const EmailVerification = sequelize.define('EmailVerification', {
  id: {
    type: DataTypes.STRING(36),
    primaryKey: true,
    defaultValue: DataTypes.UUIDV4
  },
  email: {
    type: DataTypes.STRING(191),
    allowNull: false
  },
  purpose: {
    type: DataTypes.STRING(40),
    allowNull: false,
    defaultValue: 'register'
  },
  code_hash: {
    type: DataTypes.STRING(128),
    allowNull: false
  },
  attempts: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  },
  expires_at: {
    type: DataTypes.DATE,
    allowNull: false
  },
  verified_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  consumed_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  ip_address: {
    type: DataTypes.STRING(64),
    allowNull: true
  }
}, {
  tableName: 'email_verifications',
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: 'updated_at',
  indexes: [
    { fields: ['email', 'purpose'] },
    { fields: ['expires_at'] }
  ]
});

module.exports = EmailVerification;
