// Entrada de auditoría inmutable (principio VII, FR-026 a FR-028)
import mongoose from 'mongoose';
import { ownerPolicy } from '../security/ownerPolicy.js';

const { ObjectId, Mixed } = mongoose.Schema.Types;

export const AUDIT_ACTIONS = [
  'create',
  'update',
  'delete',
  'status_change',
  'role_change',
  // Bookia V2 (data-model.md § AuditLog)
  'approve',
  'reject',
  'suspend',
  'activate',
  'assign_owner',
  'hide',
  'unhide',
  'delete_permanent',
  'restore',
  'dismiss',
  'password_change',
];
export const AUDIT_ENTITY_TYPES = [
  'book',
  'author',
  'publisher',
  'store',
  'store_book',
  'user',
  'reservation',
  'store_application',
  'review',
  'review_report',
  'price_review',
];

const auditLogSchema = new mongoose.Schema(
  {
    // null cuando la acción la ejecuta el sistema (por ejemplo, la caducidad de reservas)
    user_id: { type: ObjectId, ref: 'User', default: null },
    action: { type: String, enum: AUDIT_ACTIONS, required: true },
    entity_type: { type: String, enum: AUDIT_ENTITY_TYPES, required: true },
    entity_id: { type: ObjectId, required: true },
    entity_label: { type: String, default: '' },
    before: { type: Mixed, default: null },
    after: { type: Mixed, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: false }, minimize: false },
);

// Con _id, igual que el orden de GET /auditLogs (T098)
auditLogSchema.index({ created_at: -1, _id: -1 });
auditLogSchema.index({ entity_type: 1, created_at: -1, _id: -1 });

const IMMUTABLE_OPERATIONS = [
  'updateOne',
  'updateMany',
  'findOneAndUpdate',
  'findOneAndReplace',
  'replaceOne',
  'deleteOne',
  'deleteMany',
  'findOneAndDelete',
];

for (const operation of IMMUTABLE_OPERATIONS) {
  auditLogSchema.pre(operation, function rejectMutation() {
    throw new Error('audit_logs es inmutable');
  });
}

// Bloquea también la edición o el borrado de un documento ya guardado
auditLogSchema.pre('save', function rejectUpdateOnSave() {
  if (!this.isNew) throw new Error('audit_logs es inmutable');
});

auditLogSchema.plugin(ownerPolicy, { anyoneInserts: true });

export const AuditLog = mongoose.model('AuditLog', auditLogSchema, 'audit_logs');
