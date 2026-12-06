import mongoose from 'mongoose';
import { config } from 'dotenv';
import { connectDb, disconnectDb } from '../config/db';
import { loadEnv } from '../config/env';
import { Approval } from '../modules/approval/approval.model';
import { Contractor } from '../modules/contractor/contractor.model';
import { DocumentRecord } from '../modules/document/document.model';
import { Allocation } from '../modules/inventory/allocation.model';
import { InventoryItem } from '../modules/inventory/inventoryItem.model';
import { Organization } from '../modules/organization/organization.model';
import { Project } from '../modules/project/project.model';
import { Task, TASK_STATUSES } from '../modules/task/task.model';
import { insertUser } from '../modules/user/user.service';

config({ quiet: true });

// Demo password, for local development only (seed refuses to run in production).
const DEMO_PASSWORD = 'Password123!';
const daysFromNow = (days: number) => new Date(Date.now() + days * 24 * 60 * 60 * 1000);

async function seed() {
  const env = loadEnv();
  if (env.NODE_ENV === 'production') throw new Error('Refusing to seed a production database');

  await connectDb(env.MONGO_URI);
  await mongoose.connection.dropDatabase(); // start clean, so the seed can be re-run any time
  await mongoose.syncIndexes(); // dropDatabase also removes indexes (like the unique email)

  // ---------- organizations and users ----------
  const acme = await Organization.create({ name: 'Acme Construction' });
  const beta = await Organization.create({ name: 'Beta Builders' }); // second tenant, to test isolation
  const acmeId = acme.id as string;
  const betaId = beta.id as string;

  const make = (orgId: string | null, name: string, email: string, role: Parameters<typeof insertUser>[0]['role']) =>
    insertUser({ orgId, name, email, role, password: DEMO_PASSWORD });

  await make(null, 'Super Admin', 'super@demo.com', 'SUPER_ADMIN');
  const asha = await make(acmeId, 'Asha Admin', 'admin@acme.com', 'ORG_ADMIN');
  const pavan = await make(acmeId, 'Pavan Manager', 'pm@acme.com', 'PROJECT_MANAGER');
  const sana = await make(acmeId, 'Sana Engineer', 'engineer@acme.com', 'SITE_ENGINEER');
  const chandan = await make(acmeId, 'Chandan Contractor', 'contractor@acme.com', 'CONTRACTOR');
  const bela = await make(betaId, 'Bela Admin', 'admin@beta.com', 'ORG_ADMIN');

  // ---------- projects ----------
  const tower = await Project.create({
    orgId: acmeId, name: 'Skyline Tower', location: 'Mumbai', status: 'ACTIVE',
    description: '24 floor residential tower', startDate: daysFromNow(-60), endDate: daysFromNow(300),
    members: [pavan._id, sana._id, chandan._id], createdBy: asha._id,
  });
  const mall = await Project.create({
    orgId: acmeId, name: 'Green Mall', location: 'Pune', status: 'PLANNING',
    members: [pavan._id], createdBy: asha._id,
  });
  const bridge = await Project.create({
    orgId: acmeId, name: 'River Bridge', location: 'Nashik', status: 'COMPLETED',
    members: [sana._id], createdBy: asha._id,
  });
  await Project.create({ orgId: betaId, name: 'Metro Depot', location: 'Delhi', status: 'ACTIVE', createdBy: bela._id });

  // ---------- tasks (with dependencies, so the DONE rule can be tried) ----------
  const task = (title: string, status: (typeof TASK_STATUSES)[number], position: number, extra: Record<string, unknown> = {}) =>
    Task.create({ orgId: acmeId, projectId: tower._id, title, status, position, createdBy: asha._id, ...extra });

  const foundation = await task('Pour foundation', 'DONE', 1000, { priority: 'HIGH', assigneeId: sana._id });
  const columns = await task('Build columns', 'IN_PROGRESS', 1000, {
    priority: 'HIGH', assigneeId: chandan._id, dueDate: daysFromNow(10), dependencies: [foundation._id],
  });
  const plumbing = await task('Plumbing rough-in', 'TODO', 1000, { priority: 'MEDIUM', assigneeId: chandan._id, dueDate: daysFromNow(20) });
  await task('Electrical wiring', 'TODO', 2000, { priority: 'MEDIUM', assigneeId: sana._id });
  await task('Wall plastering', 'BLOCKED', 1000, {
    priority: 'LOW', description: 'Waiting for plumbing', dependencies: [columns._id, plumbing._id],
  });
  await task('Site safety audit', 'TODO', 3000, { priority: 'HIGH', dueDate: daysFromNow(3) });

  // ---------- inventory ----------
  const cement = await InventoryItem.create({ orgId: acmeId, name: 'Cement', sku: 'CEM-50', unit: 'bag', quantity: 220, lowStockThreshold: 50 });
  await InventoryItem.create({ orgId: acmeId, name: 'Steel rods 12mm', sku: 'STL-12', unit: 'kg', quantity: 1800, lowStockThreshold: 500 });
  await InventoryItem.create({ orgId: acmeId, name: 'Bricks', sku: 'BRK-01', unit: 'pcs', quantity: 40, lowStockThreshold: 100 }); // low stock on purpose
  await InventoryItem.create({ orgId: betaId, name: 'Cement', sku: 'CEM-50', unit: 'bag', quantity: 90 });
  await Allocation.create({ orgId: acmeId, itemId: cement._id, projectId: tower._id, quantity: 30, allocatedBy: sana._id });

  // ---------- approvals ----------
  await Approval.create({
    orgId: acmeId, projectId: tower._id, type: 'MATERIAL', title: '100 bags of cement', amount: 45000,
    description: 'For the 5th floor slab', requestedBy: sana._id,
  });
  await Approval.create({
    orgId: acmeId, projectId: tower._id, type: 'EXPENSE', title: 'Crane rental, 3 days', amount: 90000, requestedBy: pavan._id,
  });
  await Approval.create({
    orgId: acmeId, projectId: mall._id, type: 'CHANGE_ORDER', title: 'Extra parking level', amount: 500000,
    requestedBy: sana._id, status: 'APPROVED', decidedAt: new Date(),
    history: [{ reviewer: asha._id, decision: 'APPROVED', comment: 'Approved within contingency budget', at: new Date() }],
  });

  // ---------- contractors and documents ----------
  await Contractor.create({
    orgId: acmeId, name: 'Chandan Electricals', trade: 'Electrical', contactName: 'Chandan Rao', phone: '+91 98765 43210',
    email: 'contractor@acme.com', userId: chandan._id, projectIds: [tower._id], createdBy: asha._id,
  });
  await Contractor.create({
    orgId: acmeId, name: 'AquaFlow Plumbing', trade: 'Plumbing', contactName: 'Ravi Patil', phone: '+91 91234 56780',
    projectIds: [tower._id, mall._id], createdBy: asha._id,
  });
  await DocumentRecord.create({
    orgId: acmeId, projectId: tower._id, name: 'Structural drawings v3', category: 'DRAWING',
    url: 'https://example.com/docs/structural-v3.pdf', uploadedBy: sana._id,
  });
  await DocumentRecord.create({
    orgId: acmeId, projectId: tower._id, name: 'Municipal building permit', category: 'PERMIT',
    url: 'https://example.com/docs/permit.pdf', uploadedBy: asha._id,
  });
  void bridge; // kept so the demo has a COMPLETED project as well

  console.log('Seeded 2 organizations. Password for every user:', DEMO_PASSWORD);
  console.table([
    { email: 'super@demo.com', role: 'SUPER_ADMIN', org: '-' },
    { email: 'admin@acme.com', role: 'ORG_ADMIN', org: 'Acme' },
    { email: 'pm@acme.com', role: 'PROJECT_MANAGER', org: 'Acme' },
    { email: 'engineer@acme.com', role: 'SITE_ENGINEER', org: 'Acme' },
    { email: 'contractor@acme.com', role: 'CONTRACTOR', org: 'Acme' },
    { email: 'admin@beta.com', role: 'ORG_ADMIN', org: 'Beta' },
  ]);
  await disconnectDb();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
