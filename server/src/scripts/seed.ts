import mongoose from 'mongoose';
import { config } from 'dotenv';
import { connectDb, disconnectDb } from '../config/db';
import { loadEnv } from '../config/env';
import { Organization } from '../modules/organization/organization.model';
import { insertUser } from '../modules/user/user.service';

config({ quiet: true });

// Demo password, for local development only (seed refuses to run in production).
const DEMO_PASSWORD = 'Password123!';

async function seed() {
  const env = loadEnv();
  if (env.NODE_ENV === 'production') throw new Error('Refusing to seed a production database');

  await connectDb(env.MONGO_URI);
  await mongoose.connection.dropDatabase(); // start clean, so the seed can be re-run any time
  await mongoose.syncIndexes(); // dropDatabase also removes indexes (like the unique email)

  const acme = await Organization.create({ name: 'Acme Construction' });
  const beta = await Organization.create({ name: 'Beta Builders' }); // second tenant, to test isolation

  const users = [
    { orgId: null, name: 'Super Admin', email: 'super@demo.com', role: 'SUPER_ADMIN' },
    { orgId: acme.id, name: 'Asha Admin', email: 'admin@acme.com', role: 'ORG_ADMIN' },
    { orgId: acme.id, name: 'Pavan Manager', email: 'pm@acme.com', role: 'PROJECT_MANAGER' },
    { orgId: acme.id, name: 'Sana Engineer', email: 'engineer@acme.com', role: 'SITE_ENGINEER' },
    { orgId: acme.id, name: 'Chandan Contractor', email: 'contractor@acme.com', role: 'CONTRACTOR' },
    { orgId: beta.id, name: 'Bela Admin', email: 'admin@beta.com', role: 'ORG_ADMIN' },
  ] as const;
  for (const u of users) await insertUser({ ...u, password: DEMO_PASSWORD });

  console.log('Seeded 2 organizations and', users.length, 'users. Password for all:', DEMO_PASSWORD);
  console.table(users.map((u) => ({ email: u.email, role: u.role })));
  await disconnectDb();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
