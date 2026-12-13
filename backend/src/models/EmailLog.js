import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

const EmailLog = sequelize.define(
  'EmailLog',
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    organizationId: {
      type: DataTypes.UUID,
      allowNull: true,
      field: 'organization_id',
    },
    direction: {
      type: DataTypes.STRING(16),
      allowNull: false,
      defaultValue: 'outbound', // 'outbound' | 'inbound'
    },
    provider: {
      type: DataTypes.STRING(32),
      allowNull: true, // 'smtp' | 'resend' | 'brevo' | 'webhook' | 'imap'
    },
    source: {
      type: DataTypes.STRING(32),
      allowNull: true, // 'tenant' | 'provider' | 'env' | 'inbound'
    },
    fromEmail: {
      type: DataTypes.STRING(255),
      allowNull: true,
      field: 'from_email',
    },
    toEmail: {
      type: DataTypes.STRING(512),
      allowNull: true,
      field: 'to_email',
    },
    ccEmails: {
      type: DataTypes.JSONB,
      allowNull: true,
      defaultValue: [],
      field: 'cc_emails',
    },
    subject: {
      type: DataTypes.STRING(512),
      allowNull: true,
    },
    status: {
      type: DataTypes.STRING(32),
      allowNull: false,
      defaultValue: 'sent', // 'sent' | 'failed' | 'received' | 'ignored' | 'rejected'
    },
    action: {
      type: DataTypes.STRING(64),
      allowNull: true, // 'ticket_created' | 'comment_added' | 'ignored' | 'rejected' | 'outbound_send'
    },
    messageId: {
      type: DataTypes.STRING(255),
      allowNull: true,
      field: 'message_id',
    },
    ticketId: {
      type: DataTypes.UUID,
      allowNull: true,
      field: 'ticket_id',
    },
    ticketNumber: {
      type: DataTypes.STRING(64),
      allowNull: true,
      field: 'ticket_number',
    },
    errorMessage: {
      type: DataTypes.TEXT,
      allowNull: true,
      field: 'error_message',
    },
    htmlBody: {
      type: DataTypes.TEXT,
      allowNull: true,
      field: 'html_body',
    },
    textBody: {
      type: DataTypes.TEXT,
      allowNull: true,
      field: 'text_body',
    },
    replyTo: {
      type: DataTypes.STRING(255),
      allowNull: true,
      field: 'reply_to',
    },
    retryCount: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      field: 'retry_count',
    },
    metadata: {
      type: DataTypes.JSONB,
      allowNull: true,
      defaultValue: {},
    },
  },
  {
    tableName: 'email_logs',
    timestamps: true,
    underscored: true,
    indexes: [
      { fields: ['organization_id'] },
      { fields: ['direction'] },
      { fields: ['status'] },
      { fields: ['created_at'] },
      { fields: ['ticket_id'] },
    ],
  }
);

export default EmailLog;
