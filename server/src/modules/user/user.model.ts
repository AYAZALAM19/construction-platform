import { Schema, model } from 'mongoose';
import { ROLES } from '../../lib/roles';
import { cleanJson } from '../../lib/toJSON';

const userSchema = new Schema(
  {
    // null only for SUPER_ADMIN, who belongs to no organization.
    orgId: { type: Schema.Types.ObjectId, ref: 'Organization', default: null, index: true },
    name: { type: String, required: true, trim: true },
    // Emails are unique across the whole platform, so login needs only email + password.
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    // select: false means queries do not return the hash unless asked explicitly.
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ROLES, required: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true, toJSON: cleanJson },
);

export const User = model('User', userSchema);
