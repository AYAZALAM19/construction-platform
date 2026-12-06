import mongoose from 'mongoose';
import { config } from 'dotenv';
import { connectDb, disconnectDb } from '../config/db';
import { loadEnv } from '../config/env';
import { Approval } from '../modules/approval/approval.model';
import { Contractor } from '../modules/contractor/contractor.model';
import { Expense } from '../modules/expense/expense.model';
import { InventoryItem } from '../modules/inventory/inventoryItem.model';
import { Organization } from '../modules/organization/organization.model';
import { Project } from '../modules/project/project.model';
import { Task } from '../modules/task/task.model';
import { User } from '../modules/user/user.model';
import { seedDemoData } from './seedData';

config({ quiet: true });

async function seed() {
  const env = loadEnv();
  if (env.NODE_ENV === 'production') throw new Error('Refusing to seed a production database');

  await connectDb(env.MONGO_URI);
  await mongoose.connection.dropDatabase(); // start clean, so the seed can be re-run any time
  await mongoose.syncIndexes(); // dropDatabase also removes indexes (like the unique email)

  const { password } = await seedDemoData();

  const count = async (model: { countDocuments: () => Promise<number> }) => model.countDocuments();
  console.log('Seeded:', {
    organizations: await count(Organization), users: await count(User), projects: await count(Project), tasks: await count(Task),
    contractors: await count(Contractor), materials: await count(InventoryItem), approvals: await count(Approval),
    expenses: await count(Expense),
  });
  console.log('Password for every user:', password);
  console.table([
    { email: 'super@demo.com', role: 'SUPER_ADMIN', org: '-' },
    { email: 'admin@acme.com', role: 'ORG_ADMIN', org: 'Acme' },
    { email: 'pm@acme.com', role: 'PROJECT_MANAGER', org: 'Acme' },
    { email: 'engineer@acme.com', role: 'SITE_ENGINEER', org: 'Acme' },
    { email: 'contractor@acme.com', role: 'CONTRACTOR', org: 'Acme' },
    { email: 'admin@beta.com', role: 'ORG_ADMIN', org: 'Beta' },
    { email: 'admin@gamma.com', role: 'ORG_ADMIN', org: 'Gamma' },
  ]);
  await disconnectDb();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
