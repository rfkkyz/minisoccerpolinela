const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const EnterpriseRecord = sequelize.define('EnterpriseRecord', {
  id: {
    type: DataTypes.STRING(36),
    primaryKey: true,
    defaultValue: DataTypes.UUIDV4
  },
  domain: {
    type: DataTypes.ENUM(
      'session', 'login_history', 'external_identity', 'api_key',
      'ai_log', 'ai_summary', 'ai_label', 'ai_approval', 'ai_eval',
      'email_outbox', 'webhook_out', 'bg_job', 'public_cache',
      'notification', 'saved_filter', 'privacy_request'
    ),
    allowNull: false
  },
  user_id: {
    type: DataTypes.STRING(36),
    allowNull: true
  },
  ref_key: {
    type: DataTypes.STRING(191),
    allowNull: true
  },
  title: {
    type: DataTypes.STRING(255),
    allowNull: true
  },
  status: {
    type: DataTypes.STRING(40),
    allowNull: false,
    defaultValue: 'active'
  },
  payload: {
    type: DataTypes.JSON,
    allowNull: true
  },
  numeric_metric: {
    type: DataTypes.DECIMAL(14, 4),
    allowNull: false,
    defaultValue: 0
  },
  retry_count: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  },
  is_read: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false
  },
  is_trusted: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false
  },
  ip_address: {
    type: DataTypes.STRING(64),
    allowNull: true
  },
  device_info: {
    type: DataTypes.STRING(255),
    allowNull: true
  },
  expires_at: {
    type: DataTypes.DATE,
    allowNull: true
  }
}, {
  tableName: 'enterprise_records',
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: 'updated_at'
});

module.exports = EnterpriseRecord;
