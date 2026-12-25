const mongoose = require('mongoose');

const auditLogSchema = new mongoose.Schema(
  {
    admin: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    adminName: { type: String, default: 'Admin', trim: true },
    action: { type: String, required: true, trim: true, maxlength: 80 },
    targetType: { type: String, default: '', trim: true, maxlength: 40 },
    targetId: { type: String, default: '', trim: true, maxlength: 80 },
    details: { type: String, default: '', trim: true, maxlength: 500 },
  },
  { timestamps: true }
);

auditLogSchema.index({ createdAt: -1 });

module.exports = mongoose.model('AuditLog', auditLogSchema);
