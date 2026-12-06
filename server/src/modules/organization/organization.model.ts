import { Schema, model } from 'mongoose';
import { cleanJson } from '../../lib/toJSON';

// The organization IS the tenant, so it has no orgId of its own.
const organizationSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true, toJSON: cleanJson },
);

export const Organization = model('Organization', organizationSchema);
