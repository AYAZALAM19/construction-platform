import { Schema, model } from 'mongoose';
import { cleanJson } from '../../lib/toJSON';

// One row per allocation: "this much of this item went to this project". Never edited or deleted.
const allocationSchema = new Schema(
  {
    orgId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
    itemId: { type: Schema.Types.ObjectId, ref: 'InventoryItem', required: true },
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
    quantity: { type: Number, required: true, min: 0 },
    allocatedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false }, toJSON: cleanJson },
);

allocationSchema.index({ orgId: 1, createdAt: -1 });
allocationSchema.index({ orgId: 1, projectId: 1, createdAt: -1 });

export const Allocation = model('Allocation', allocationSchema);
