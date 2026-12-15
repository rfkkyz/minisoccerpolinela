const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const ActivityLog = sequelize.define('ActivityLog', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  actor_id: {
    type: DataTypes.STRING(36),
    allowNull: true,
    references: {
      model: 'users',
      key: 'id'
    }
  },
  actor_role: {
    type: DataTypes.ENUM('user', 'admin', 'superadmin', 'system'),
    allowNull: false,
    defaultValue: 'user'
  },
  action: {
    type: DataTypes.STRING(100),
    allowNull: false
  },
  entity_type: {
    type: DataTypes.STRING(50),
    allowNull: true
  },
  entity_id: {
    type: DataTypes.STRING(100),
    allowNull: true
  },
  detail: {
    type: DataTypes.JSON,
    allowNull: true
  },
  ip_address: {
    type: DataTypes.STRING(45),
    allowNull: true
  },
  user_agent: {
    type: DataTypes.STRING(255),
    allowNull: true
  },
  log_category: {
    type: DataTypes.ENUM('activity', 'audit_change', 'status_history', 'decision', 'error', 'security_alert', 'comment'),
    allowNull: false,
    defaultValue: 'activity'
  },
  severity: {
    type: DataTypes.ENUM('info', 'warn', 'error', 'critical'),
    allowNull: false,
    defaultValue: 'info'
  },
  old_values: {
    type: DataTypes.JSON,
    allowNull: true
  },
  new_values: {
    type: DataTypes.JSON,
    allowNull: true
  },
  prev_hash: {
    type: DataTypes.STRING(64),
    allowNull: true
  },
  row_hash: {
    type: DataTypes.STRING(64),
    allowNull: true
  },
  created_at: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW
  }
}, {
  tableName: 'activity_logs',
  timestamps: false
});

module.exports = ActivityLog;

