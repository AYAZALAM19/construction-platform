import type { SchemaOptions } from 'mongoose';

// Makes API responses clean: "id" instead of "_id", no "__v", no password hash.
export const cleanJson: SchemaOptions['toJSON'] = {
  versionKey: false,
  transform: (_doc, ret: Record<string, unknown>) => {
    ret.id = String(ret._id);
    delete ret._id;
    delete ret.passwordHash;
    return ret;
  },
};
