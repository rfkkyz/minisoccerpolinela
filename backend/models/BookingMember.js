const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const BookingMember = sequelize.define('BookingMember', {
  id: {
    type: DataTypes.STRING(36),
    primaryKey: true,
    defaultValue: DataTypes.UUIDV4
  },
  booking_id: {
    type: DataTypes.STRING(36),
    allowNull: false
  },
  user_id: {
    type: DataTypes.STRING(36),
    allowNull: true
  },
  member_name: {
    type: DataTypes.STRING(150),
    allowNull: true
  },
  identity_number: {
    type: DataTypes.STRING(60),
    allowNull: true
  },
  role_in_team: {
    type: DataTypes.ENUM('leader', 'member'),
    allowNull: false,
    defaultValue: 'member'
  }
}, {
  tableName: 'booking_members',
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: false
});

module.exports = BookingMember;
