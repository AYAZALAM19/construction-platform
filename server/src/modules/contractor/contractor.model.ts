import { Schema, model } from 'mongoose';
import { cleanJson } from '../../lib/toJSON';

// A contractor COMPANY of an organization (not a login). It can optionally be linked to one
// user with the CONTRACTOR role, so that user can see "their" record.
const contractorSchema = new Schema(
  {
    orgId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
    name: { type: String, required: true, trim: true },
    trade: { type: String, required: true, trim: true }, // for example Electrical, Plumbing
    contactName: { type: String, trim: true },
    phone: { type: String, trim: true },
    email: { type: String, trim: true, lowercase: true },
    isActive: { type: Boolean, default: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    // Projects this contractor works on. Changed only through the assign / unassign endpoints.
    projectIds: [{ type: Schema.Types.ObjectId, ref: 'Project' }],
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true, toJSON: cleanJson },
);

// "Contractors of this org" and "the contractor linked to this user".
contractorSchema.index({ orgId: 1, createdAt: -1 });
contractorSchema.index({ orgId: 1, userId: 1 });
// Filter by trade and sort by name.
contractorSchema.index({ orgId: 1, trade: 1, name: 1 });
contractorSchema.index({ orgId: 1, name: 1 });

export const Contractor = model('Contractor', contractorSchema);
