// Reporte de una reseña por un lector (FR-047, data-model.md § ReviewReport) y la decisión del
// administrador (resolution, M6)
import mongoose from 'mongoose';
import { ownerPolicy } from '../security/ownerPolicy.js';
import { TIMESTAMPS, jsonOptions } from './schemaOptions.js';

const { ObjectId } = mongoose.Schema.Types;

export const REPORT_REASONS = [
  'harassment',
  'spam',
  'offensive',
  'false_information',
  'off_topic',
  'other',
];

// Textos de la decisión D12, en el orden en que se ofrecen (GET /config)
export const REPORT_REASON_LABELS = {
  harassment: 'Insultos o acoso',
  spam: 'Spam o publicidad',
  offensive: 'Contenido ofensivo o discriminatorio',
  false_information: 'Información posiblemente falsa',
  off_topic: 'No trata sobre el libro o revela el final sin aviso',
  other: 'Otro',
};

export const REPORT_REASON_OPTIONS = REPORT_REASONS.map((code) => ({
  code,
  label: REPORT_REASON_LABELS[code],
}));

export const REPORT_STATUSES = ['pending', 'resolved'];
export const REPORT_RESOLUTIONS = ['hidden', 'unhidden', 'deleted', 'dismissed'];
export const MAX_REPORT_DESCRIPTION = 500;
export const MAX_RESOLUTION_NOTE = 500;

const reviewReportSchema = new mongoose.Schema(
  {
    review_id: { type: ObjectId, ref: 'Review', required: [true, 'La reseña es obligatoria'] },
    // Quien reporta nunca es el autor de la reseña (lo comprueba el controlador)
    reporter_id: { type: ObjectId, ref: 'User', required: [true, 'Falta quién reporta'] },
    reason: {
      type: String,
      enum: REPORT_REASONS,
      required: [true, 'El motivo es obligatorio'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [
        MAX_REPORT_DESCRIPTION,
        `La descripción no puede superar ${MAX_REPORT_DESCRIPTION} caracteres`,
      ],
      default: null,
      // Obligatoria si el motivo es «Otro» (FR-047)
      required: [
        function descriptionRequired() {
          return this.reason === 'other';
        },
        'Describe el motivo del reporte',
      ],
    },
    status: { type: String, enum: REPORT_STATUSES, default: 'pending' },
    resolution: { type: String, enum: [...REPORT_RESOLUTIONS, null], default: null },
    resolved_by: { type: ObjectId, ref: 'User', default: null },
    resolved_at: { type: Date, default: null },
    // Nota opcional del administrador al decidir (POST /reviews/:id/moderation o /dismiss)
    resolution_note: {
      type: String,
      trim: true,
      maxlength: [
        MAX_RESOLUTION_NOTE,
        `La nota no puede superar ${MAX_RESOLUTION_NOTE} caracteres`,
      ],
      default: null,
    },
  },
  { timestamps: TIMESTAMPS, toJSON: jsonOptions() },
);

// Un lector no puede reportar dos veces la misma reseña (FR-047)
reviewReportSchema.index({ review_id: 1, reporter_id: 1 }, { unique: true });
reviewReportSchema.index({ status: 1, created_at: -1 });

reviewReportSchema.plugin(ownerPolicy, { owners: { reporter_id: 'userId' } });

export const ReviewReport = mongoose.model('ReviewReport', reviewReportSchema, 'review_reports');
