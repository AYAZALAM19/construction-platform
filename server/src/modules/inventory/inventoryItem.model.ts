import { Schema, model } from 'mongoose';
import { cleanJson } from '../../lib/toJSON';

const inventoryItemSchema = new Schema(
  {
    orgId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
    name: { type: String, required: true, trim: true },
    sku: { type: String, trim: true },
    unit: { type: String, required: true, trim: true }, // bag, kg, pcs ...
    // Stock on hand. min: 0 is a safety net; the real guard is the conditional update in the service.
    quantity: { type: Number, required: true, default: 0, min: 0 },
    lowStockThreshold: { type: Number, min: 0 },
  },
  { timestamps: true, toJSON: cleanJson },
);

inventoryItemSchema.index({ orgId: 1, name: 1 });
// A sku must be unique inside one organization. Items without a sku are not checked (partial index).
inventoryItemSchema.index({ orgId: 1, sku: 1 }, { unique: true, partialFilterExpression: { sku: { $type: 'string' } } });

export const InventoryItem = model('InventoryItem', inventoryItemSchema);
