const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const RbacAccess = sequelize.define('RbacAccess', {
  id: {
    type: DataTypes.STRING(36),
    primaryKey: true,
    defaultValue: DataTypes.UUIDV4
  },
  record_type: {
    type: DataTypes.ENUM('role', 'permission', 'role_permission', 'user_role', 'temp_grant', 'approval_request', 'access_review'),
    allowNull: false
  },
  code: {
    type: DataTypes.STRING(80),
    allowNull: false
  },
  parent_code: {
    type: DataTypes.STRING(80),
    allowNull: true
  },
  name: {
    type: DataTypes.STRING(150),
    allowNull: true
  },
  description: {
    type: DataTypes.STRING(255),
    allowNull: true
  },
  target_user_id: {
    type: DataTypes.STRING(36),
    allowNull: true
  },
  role_code: {
    type: DataTypes.STRING(80),
    allowNull: true
  },
  permission_code: {
    type: DataTypes.STRING(80),
    allowNull: true
  },
  status: {
    type: DataTypes.ENUM('active', 'pending', 'approved', 'rejected', 'revoked', 'expired'),
    allowNull: false,
    defaultValue: 'active'
  },
  expires_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  requested_by: {
    type: DataTypes.STRING(36),
    allowNull: true
  },
  approved_by: {
    type: DataTypes.STRING(36),
    allowNull: true
  },
  reviewed_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  reason: {
    type: DataTypes.STRING(255),
    allowNull: true
  }
}, {
  tableName: 'rbac_access',
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: 'updated_at'
});

module.exports = RbacAccess;
