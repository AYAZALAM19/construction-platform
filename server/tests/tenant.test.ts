import mongoose, { Schema } from 'mongoose';
import { AppError } from '../src/lib/AppError';
import type { AuthContext } from '../src/lib/roles';
import { createScoped, findByIdScoped, findScoped, tenantFilter } from '../src/lib/tenant';
import { useTestDb } from './helpers/testDb';

// A tiny tenant model, only for testing the helper.
const Widget = mongoose.model('Widget', new Schema({ orgId: { type: Schema.Types.ObjectId, required: true }, name: String }));

const orgA = new mongoose.Types.ObjectId();
const orgB = new mongoose.Types.ObjectId();
const userA: AuthContext = { userId: String(new mongoose.Types.ObjectId()), orgId: String(orgA), role: 'ORG_ADMIN' };
const superAdmin: AuthContext = { userId: String(new mongoose.Types.ObjectId()), orgId: null, role: 'SUPER_ADMIN' };

useTestDb();

describe('tenantFilter', () => {
  it('adds the orgId of the caller', () => {
    expect(tenantFilter(userA, { name: 'x' })).toEqual({ name: 'x', orgId: String(orgA) });
  });

  it('overrides an orgId smuggled into the filter', () => {
    expect(tenantFilter(userA, { orgId: String(orgB) })).toEqual({ orgId: String(orgA) });
  });

  it('adds nothing for SUPER_ADMIN', () => {
    expect(tenantFilter(superAdmin, { name: 'x' })).toEqual({ name: 'x' });
  });

  it('403 for a non-super user without an org', () => {
    const lost: AuthContext = { userId: 'u', orgId: null, role: 'ORG_ADMIN' };
    expect(() => tenantFilter(lost)).toThrow(AppError);
  });
});

describe('scoped queries', () => {
  it('findScoped returns only the caller org documents', async () => {
    await Widget.create([{ orgId: orgA, name: 'a' }, { orgId: orgB, name: 'b' }]);
    const found = await findScoped(Widget, userA);
    expect(found.map((w) => w.name)).toEqual(['a']);
  });

  it('SUPER_ADMIN sees every org', async () => {
    await Widget.create([{ orgId: orgA, name: 'a' }, { orgId: orgB, name: 'b' }]);
    expect(await findScoped(Widget, superAdmin)).toHaveLength(2);
  });

  it('findByIdScoped returns 404 (not 403) for another org document', async () => {
    const other = await Widget.create({ orgId: orgB, name: 'b' });
    await expect(findByIdScoped(Widget, userA, other.id)).rejects.toMatchObject({ status: 404, code: 'NOT_FOUND' });
  });

  it('findByIdScoped returns 404 for a malformed id instead of crashing', async () => {
    await expect(findByIdScoped(Widget, userA, 'not-an-id')).rejects.toMatchObject({ status: 404 });
  });

  it('createScoped takes orgId from the caller and ignores one in the data', async () => {
    const doc = await createScoped(Widget, userA, { name: 'new', orgId: orgB } as never);
    expect(String(doc.orgId)).toBe(String(orgA));
  });

  it('createScoped refuses SUPER_ADMIN, who has no org', async () => {
    await expect(createScoped(Widget, superAdmin, { name: 'x' })).rejects.toMatchObject({ status: 403 });
  });
});
