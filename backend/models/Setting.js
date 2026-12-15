const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Setting = sequelize.define('Setting', {
  key: {
    type: DataTypes.STRING(50),
    primaryKey: true
  },
  value: {
    type: DataTypes.TEXT,
    allowNull: false
  },
  updated_by: {
    type: DataTypes.STRING(36),
    allowNull: true,
    references: {
      model: 'users',
      key: 'id'
    }
  },
  ref_group: {
    type: DataTypes.STRING(40),
    allowNull: false,
    defaultValue: 'config'
  },
  parent_key: {
    type: DataTypes.STRING(50),
    allowNull: true
  },
  label: {
    type: DataTypes.STRING(150),
    allowNull: true
  },
  is_active: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: true
  }
}, {
  tableName: 'settings',
  timestamps: true,
  createdAt: false,
  updatedAt: 'updated_at'
});

module.exports = Setting;

