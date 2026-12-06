import { Schema, model } from 'mongoose';
import { cleanJson } from '../../lib/toJSON';

export const DOCUMENT_CATEGORIES = ['DRAWING', 'PERMIT', 'CONTRACT', 'REPORT', 'OTHER'] as const;

// Metadata only: we store a link to the file, not the file itself.
// Named DocumentRecord because "Document" already means a Mongoose document / the browser DOM.
const documentSchema = new Schema(
  {
    orgId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
    name: { type: String, required: true, trim: true },
    category: { type: String, enum: DOCUMENT_CATEGORIES, required: true },
    url: { type: String, required: true, trim: true },
    description: { type: String, trim: true },
    uploadedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true, toJSON: cleanJson },
);

// "Documents of this project, newest first" and "all documents of this org".
documentSchema.index({ orgId: 1, projectId: 1, createdAt: -1 });

export const DocumentRecord = model('Document', documentSchema);
