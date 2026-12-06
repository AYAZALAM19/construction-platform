import { Types } from 'mongoose';
import { Approval } from '../modules/approval/approval.model';
import { Comment } from '../modules/comment/comment.model';
import { Contractor } from '../modules/contractor/contractor.model';
import { DocumentRecord } from '../modules/document/document.model';
import { EXPENSE_CATEGORIES, Expense } from '../modules/expense/expense.model';
import { Allocation } from '../modules/inventory/allocation.model';
import { InventoryItem } from '../modules/inventory/inventoryItem.model';
import { Notification } from '../modules/notification/notification.model';
import { Organization } from '../modules/organization/organization.model';
import { Project } from '../modules/project/project.model';
import { TASK_STATUSES, Task } from '../modules/task/task.model';
import { insertUser } from '../modules/user/user.service';

// Demo password, for local development only (seed refuses to run in production).
const DEMO_PASSWORD = 'Password123!';
const DAY = 24 * 60 * 60 * 1000;
const daysFromNow = (days: number) => new Date(Date.now() + days * DAY);

// A tiny seeded random generator: the "random" demo data is the same on every run,
// so what you see in a screen recording is always reproducible.
let state = 42;
const rand = () => {
  state = (state * 1664525 + 1013904223) % 4294967296;
  return state / 4294967296;
};
const pick = <T>(items: readonly T[]): T => items[Math.floor(rand() * items.length)];
const between = (min: number, max: number) => Math.floor(min + rand() * (max - min + 1));

type Role = Parameters<typeof insertUser>[0]['role'];
type TaskStatus = (typeof TASK_STATUSES)[number];

const TASK_TITLES = [
  'Excavation', 'Pour foundation', 'Rebar tying', 'Formwork', 'Build columns', 'Slab casting', 'Brick masonry',
  'Plumbing rough-in', 'Electrical conduits', 'Waterproofing', 'Wall plastering', 'Flooring', 'Window fitting',
  'Painting', 'Lift installation', 'Fire safety fitting', 'Site safety audit', 'Scaffolding', 'Curing check',
  'Tile work', 'False ceiling', 'HVAC ducting', 'Landscaping', 'Final inspection',
];
const MATERIALS: [string, string][] = [
  ['Cement', 'bag'], ['Steel rods 8mm', 'kg'], ['Steel rods 12mm', 'kg'], ['Bricks', 'pcs'], ['River sand', 'ton'],
  ['Crushed stone', 'ton'], ['Concrete blocks', 'pcs'], ['Plywood sheets', 'pcs'], ['PVC pipes 4in', 'pcs'],
  ['Copper wire 2.5mm', 'm'], ['Ceramic tiles', 'box'], ['Paint white 20L', 'can'], ['Waterproofing paste', 'kg'],
  ['Binding wire', 'kg'], ['Gravel', 'ton'], ['Fly ash bricks', 'pcs'], ['Glass panels', 'pcs'], ['Door frames', 'pcs'],
  ['Switch boards', 'pcs'], ['LED panels', 'pcs'], ['Gypsum boards', 'pcs'], ['Insulation rolls', 'roll'],
  ['Welding rods', 'box'], ['Nails 3in', 'kg'], ['Safety helmets', 'pcs'], ['Safety harness', 'pcs'], ['Scaffold pipes', 'pcs'],
  ['Hydraulic cement', 'bag'], ['Epoxy grout', 'kg'], ['Marble slabs', 'pcs'], ['Granite slabs', 'pcs'],
  ['Wall putty', 'bag'], ['Primer 20L', 'can'], ['Sanitary fittings', 'set'], ['Water tanks 1000L', 'pcs'],
  ['Cable trays', 'm'], ['Conduit pipes', 'm'], ['Bitumen', 'drum'], ['Geotextile', 'roll'], ['Rebar couplers', 'pcs'],
  ['Angle iron', 'kg'], ['Roofing sheets', 'pcs'], ['Drain covers', 'pcs'], ['Expansion joints', 'm'],
  ['Curing compound', 'can'], ['Form oil', 'can'],
];
const TRADES = ['Electrical', 'Plumbing', 'Masonry', 'Carpentry', 'Painting', 'HVAC', 'Roofing', 'Flooring', 'Welding', 'Excavation'];
const COMPANY_WORDS = ['Apex', 'Prime', 'Sunrise', 'Metro', 'Titan', 'Vertex', 'Bluestone', 'Granite', 'Ironclad', 'Skyline', 'Orbit', 'Pioneer'];
const PEOPLE = ['Rahul Mehta', 'Priya Nair', 'Arjun Rao', 'Neha Kulkarni', 'Vikram Joshi', 'Sneha Iyer', 'Karan Shah', 'Meera Das', 'Rohan Gupta', 'Anita Verma'];
const APPROVAL_TITLES: [string, 'MATERIAL' | 'EXPENSE' | 'CHANGE_ORDER' | 'OTHER'][] = [
  ['Extra cement for slab', 'MATERIAL'], ['Steel rods restock', 'MATERIAL'], ['Crane rental', 'EXPENSE'], ['Overtime labour', 'EXPENSE'],
  ['Change facade glass', 'CHANGE_ORDER'], ['Add basement level', 'CHANGE_ORDER'], ['Temporary road repair', 'OTHER'], ['Tiles upgrade', 'MATERIAL'],
];


// Fills an EMPTY database with the demo data. The caller connects (and clears) the database first.
export async function seedDemoData() {
  // ---------- organizations ----------
  const acme = await Organization.create({ name: 'Acme Construction' });
  const beta = await Organization.create({ name: 'Beta Builders' }); // second tenant, to test isolation
  const gamma = await Organization.create({ name: 'Gamma Infra' }); // third tenant
  const acmeId = acme.id as string;
  const betaId = beta.id as string;
  const gammaId = gamma.id as string;

  // ---------- users (20 in total) ----------
  const make = (orgId: string | null, name: string, email: string, role: Role) =>
    insertUser({ orgId, name, email, role, password: DEMO_PASSWORD });

  await make(null, 'Super Admin', 'super@demo.com', 'SUPER_ADMIN');
  const asha = await make(acmeId, 'Asha Admin', 'admin@acme.com', 'ORG_ADMIN');
  const pavan = await make(acmeId, 'Pavan Manager', 'pm@acme.com', 'PROJECT_MANAGER');
  const sana = await make(acmeId, 'Sana Engineer', 'engineer@acme.com', 'SITE_ENGINEER');
  const chandan = await make(acmeId, 'Chandan Contractor', 'contractor@acme.com', 'CONTRACTOR');
  const bela = await make(betaId, 'Bela Admin', 'admin@beta.com', 'ORG_ADMIN');
  // more people, so lists, assignee pickers and filters have something to show
  const acmePms = [pavan, await make(acmeId, 'Pooja Manager', 'pm2@acme.com', 'PROJECT_MANAGER'), await make(acmeId, 'Manoj Manager', 'pm3@acme.com', 'PROJECT_MANAGER')];
  const acmeEngineers = [sana, await make(acmeId, 'Esha Engineer', 'engineer2@acme.com', 'SITE_ENGINEER'), await make(acmeId, 'Imran Engineer', 'engineer3@acme.com', 'SITE_ENGINEER'), await make(acmeId, 'Tara Engineer', 'engineer4@acme.com', 'SITE_ENGINEER')];
  const acmeContractors = [chandan, await make(acmeId, 'Chirag Contractor', 'contractor2@acme.com', 'CONTRACTOR'), await make(acmeId, 'Charu Contractor', 'contractor3@acme.com', 'CONTRACTOR')];
  const betaPm = await make(betaId, 'Bhavin Manager', 'pm@beta.com', 'PROJECT_MANAGER');
  const betaEngineer = await make(betaId, 'Bina Engineer', 'engineer@beta.com', 'SITE_ENGINEER');
  const betaContractor = await make(betaId, 'Balu Contractor', 'contractor@beta.com', 'CONTRACTOR');
  const gita = await make(gammaId, 'Gita Admin', 'admin@gamma.com', 'ORG_ADMIN');
  const gammaPm = await make(gammaId, 'Gopal Manager', 'pm@gamma.com', 'PROJECT_MANAGER');
  const gammaEngineer = await make(gammaId, 'Gauri Engineer', 'engineer@gamma.com', 'SITE_ENGINEER');
  const gammaContractor = await make(gammaId, 'Girish Contractor', 'contractor@gamma.com', 'CONTRACTOR');

  type Person = { _id: Types.ObjectId };
  interface OrgPeople { id: string; admin: Person; pms: Person[]; engineers: Person[]; contractors: Person[] }
  const orgs: OrgPeople[] = [
    { id: acmeId, admin: asha, pms: acmePms, engineers: acmeEngineers, contractors: acmeContractors },
    { id: betaId, admin: bela, pms: [betaPm], engineers: [betaEngineer], contractors: [betaContractor] },
    { id: gammaId, admin: gita, pms: [gammaPm], engineers: [gammaEngineer], contractors: [gammaContractor] },
  ];
  const [acmePeople] = orgs;

  // ---------- projects (10 in total) ----------
  interface ProjectSpec { org: OrgPeople; name: string; location: string; status: 'PLANNING' | 'ACTIVE' | 'ON_HOLD' | 'COMPLETED'; budget: number; description?: string; members?: Person[]; start: number; end: number }
  const specs: ProjectSpec[] = [
    { org: acmePeople, name: 'Skyline Tower', location: 'Mumbai', status: 'ACTIVE', budget: 5_000_000, description: '24 floor residential tower', members: [pavan, sana, chandan], start: -60, end: 300 },
    { org: acmePeople, name: 'Green Mall', location: 'Pune', status: 'PLANNING', budget: 12_000_000, members: [pavan], start: 10, end: 400 },
    { org: acmePeople, name: 'River Bridge', location: 'Nashik', status: 'COMPLETED', budget: 3_000_000, members: [sana], start: -400, end: -30 },
    { org: acmePeople, name: 'Harbor Residency', location: 'Mumbai', status: 'ACTIVE', budget: 800_000, description: 'Sea-facing apartments', start: -90, end: 200 },
    { org: acmePeople, name: 'City Hospital Wing', location: 'Pune', status: 'ACTIVE', budget: 20_000_000, description: 'New 120 bed wing', start: -30, end: 500 },
    { org: acmePeople, name: 'Airport Road Flyover', location: 'Nagpur', status: 'ON_HOLD', budget: 6_000_000, start: -120, end: 150 },
    { org: orgs[1], name: 'Metro Depot', location: 'Delhi', status: 'ACTIVE', budget: 9_000_000, start: -45, end: 250 },
    { org: orgs[1], name: 'Riverside Plaza', location: 'Jaipur', status: 'ACTIVE', budget: 400_000, start: -70, end: 120 },
    { org: orgs[2], name: 'Solar Park Phase 1', location: 'Jodhpur', status: 'ACTIVE', budget: 15_000_000, start: -20, end: 330 },
    { org: orgs[2], name: 'Warehouse Hub', location: 'Surat', status: 'PLANNING', budget: 2_500_000, start: 20, end: 220 },
  ];

  const projects: { _id: Types.ObjectId; name: string; org: OrgPeople; members: Person[]; status: string; budget: number }[] = [];
  for (const spec of specs) {
    const members = spec.members ?? [spec.org.pms[0], ...spec.org.engineers.slice(0, 2), spec.org.contractors[0]];
    // Three active projects are behind schedule on purpose: their foundation milestone is late (dashboard: delayed milestones).
    const behind = ['Harbor Residency', 'Airport Road Flyover', 'Riverside Plaza'].includes(spec.name);
    const foundationDone = spec.status !== 'PLANNING' && !behind;
    const project = await Project.create({
      orgId: spec.org.id, name: spec.name, location: spec.location, status: spec.status, description: spec.description,
      startDate: daysFromNow(spec.start), endDate: daysFromNow(spec.end), budget: spec.budget,
      members: members.map((m) => m._id), createdBy: spec.org.admin._id,
      milestones: [
        { title: 'Foundation complete', phase: 'Foundation', dueDate: daysFromNow(spec.start + 60), status: foundationDone ? 'COMPLETED' : 'PENDING', completedAt: foundationDone ? daysFromNow(spec.start + 55) : undefined },
        { title: 'Structure topped out', phase: 'Structure', dueDate: daysFromNow(spec.start + 150), status: spec.status === 'COMPLETED' ? 'COMPLETED' : 'PENDING' },
        { title: 'Handover', phase: 'Finishing', dueDate: daysFromNow(spec.end), status: spec.status === 'COMPLETED' ? 'COMPLETED' : 'PENDING' },
      ],
    });
    projects.push({ _id: project._id, name: spec.name, org: spec.org, members, status: spec.status, budget: spec.budget });
  }
  const tower = projects[0];
  const mall = projects[1];

  // ---------- tasks (100 in total) ----------
  // Skyline Tower keeps a hand-made set, so the dependency rule can be tried in a demo.
  const task = (title: string, status: TaskStatus, position: number, extra: Record<string, unknown> = {}) =>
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

  // The other 94 are generated. A DONE task only ever depends on DONE tasks (the same rule the API enforces).
  const generated: Record<string, unknown>[] = [];
  for (const project of projects) {
    const count = project === tower ? 13 : 9;
    const made: { _id: Types.ObjectId; status: TaskStatus }[] = [];
    const nextPosition: Record<string, number> = {};
    const assignable = [...project.members];
    for (let i = 0; i < count; i += 1) {
      const roll = rand();
      const status: TaskStatus = roll < 0.35 ? 'TODO' : roll < 0.6 ? 'IN_PROGRESS' : roll < 0.7 ? 'BLOCKED' : 'DONE';
      const candidates = status === 'DONE' ? made.filter((t) => t.status === 'DONE') : made;
      const dependencies = candidates.length > 0 && rand() < 0.4 ? [pick(candidates)._id] : [];
      const _id = new Types.ObjectId();
      nextPosition[status] = (nextPosition[status] ?? 0) + 1000;
      generated.push({
        _id, orgId: project.org.id, projectId: project._id, title: `${pick(TASK_TITLES)} #${i + 1}`, status,
        priority: pick(['LOW', 'MEDIUM', 'HIGH'] as const), position: nextPosition[status], dependencies,
        assigneeId: rand() < 0.8 ? pick(assignable)._id : null,
        ...(rand() < 0.7 && { dueDate: daysFromNow(between(-10, 50)) }), // some are already overdue
        createdBy: project.org.admin._id, version: 0,
      });
      made.push({ _id, status });
    }
  }
  await Task.insertMany(generated as never[]);

  // ---------- inventory (50 materials in total) ----------
  const cement = await InventoryItem.create({ orgId: acmeId, name: 'Cement', sku: 'CEM-50', unit: 'bag', quantity: 220, lowStockThreshold: 50 });
  await InventoryItem.create({ orgId: acmeId, name: 'Steel rods 12mm', sku: 'STL-12', unit: 'kg', quantity: 1800, lowStockThreshold: 500 });
  await InventoryItem.create({ orgId: acmeId, name: 'Bricks', sku: 'BRK-01', unit: 'pcs', quantity: 40, lowStockThreshold: 100 }); // low stock on purpose
  await InventoryItem.create({ orgId: betaId, name: 'Cement', sku: 'CEM-50', unit: 'bag', quantity: 90 });
  const extraItems = [[acmeId, 26], [betaId, 10], [gammaId, 10]] as const;
  let materialIndex = 0;
  for (const [orgId, count] of extraItems) {
    const docs = Array.from({ length: count }, (_, n) => {
      const [name, unit] = MATERIALS[materialIndex % MATERIALS.length];
      materialIndex += 1;
      const quantity = between(0, 600);
      return { orgId, name, unit, sku: `MT-${String(n + 1).padStart(3, '0')}`, quantity, lowStockThreshold: between(20, 150) };
    });
    await InventoryItem.insertMany(docs);
  }
  await Allocation.create({ orgId: acmeId, itemId: cement._id, projectId: tower._id, quantity: 30, allocatedBy: sana._id });

  // ---------- approvals (30 in total) ----------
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
  const approvalPlan = [[acmePeople, 19], [orgs[1], 4], [orgs[2], 4]] as const;
  for (const [org, count] of approvalPlan) {
    const orgProjects = projects.filter((p) => p.org === org);
    for (let i = 0; i < count; i += 1) {
      const [title, type] = pick(APPROVAL_TITLES);
      const roll = rand();
      const status = roll < 0.4 ? 'PENDING' : roll < 0.8 ? 'APPROVED' : 'REJECTED';
      const requester = pick([...org.engineers, ...org.pms]);
      const decidedAt = status === 'PENDING' ? undefined : daysFromNow(-between(1, 20));
      await Approval.create({
        orgId: org.id, projectId: pick(orgProjects)._id, type, title: `${title} (${i + 1})`, amount: between(5, 400) * 1000,
        requestedBy: requester._id, status, decidedAt,
        history: decidedAt
          ? [{ reviewer: org.admin._id, decision: status, comment: status === 'APPROVED' ? 'Looks fine, go ahead' : 'Too expensive for this quarter', at: decidedAt }]
          : [],
      });
    }
  }

  // ---------- contractors (20 in total) and documents ----------
  await Contractor.create({
    orgId: acmeId, name: 'Chandan Electricals', trade: 'Electrical', contactName: 'Chandan Rao', phone: '+91 98765 43210',
    email: 'contractor@acme.com', userId: chandan._id, projectIds: [tower._id], createdBy: asha._id,
  });
  await Contractor.create({
    orgId: acmeId, name: 'AquaFlow Plumbing', trade: 'Plumbing', contactName: 'Ravi Patil', phone: '+91 91234 56780',
    projectIds: [tower._id, mall._id], createdBy: asha._id,
  });
  const contractorPlan = [[acmePeople, 12], [orgs[1], 4], [orgs[2], 2]] as const;
  let contractorIndex = 0;
  for (const [org, count] of contractorPlan) {
    const orgProjects = projects.filter((p) => p.org === org);
    for (let i = 0; i < count; i += 1) {
      contractorIndex += 1;
      const trade = TRADES[contractorIndex % TRADES.length];
      await Contractor.create({
        orgId: org.id, name: `${COMPANY_WORDS[contractorIndex % COMPANY_WORDS.length]} ${trade}`, trade, contactName: pick(PEOPLE),
        phone: `+91 9${between(100, 999)}${between(10000, 99999)}`, isActive: rand() < 0.85,
        projectIds: [pick(orgProjects)._id, pick(orgProjects)._id].filter((id, k, all) => all.findIndex((x) => x.equals(id)) === k),
        createdBy: org.admin._id,
      });
    }
  }
  await DocumentRecord.create({
    orgId: acmeId, projectId: tower._id, name: 'Structural drawings v3', category: 'DRAWING',
    url: 'https://example.com/docs/structural-v3.pdf', uploadedBy: sana._id,
  });
  await DocumentRecord.create({
    orgId: acmeId, projectId: tower._id, name: 'Municipal building permit', category: 'PERMIT',
    url: 'https://example.com/docs/permit.pdf', uploadedBy: asha._id,
  });
  for (const project of projects.slice(3)) {
    await DocumentRecord.create({
      orgId: project.org.id, projectId: project._id, name: `${project.name} site plan`, category: 'DRAWING',
      url: `https://example.com/docs/${project._id}.pdf`, uploadedBy: project.org.admin._id,
    });
  }

  // ---------- expenses: actual spending, with two projects deliberately over budget ----------
  const expenses: Record<string, unknown>[] = [];
  for (const project of projects) {
    if (project.status === 'PLANNING') continue;
    const overBudget = project.name === 'Harbor Residency' || project.name === 'Riverside Plaza';
    const target = project.budget * (overBudget ? 1.15 : 0.3 + rand() * 0.5); // 115%, or 30-80%, of the budget
    const parts = between(4, 6);
    for (let i = 0; i < parts; i += 1) {
      expenses.push({
        orgId: project.org.id, projectId: project._id, category: pick(EXPENSE_CATEGORIES), amount: Math.round(target / parts),
        description: 'Demo payment', spentOn: daysFromNow(-between(1, 60)), createdBy: project.org.pms[0]._id,
      });
    }
  }
  await Expense.insertMany(expenses as never[]);

  // ---------- comments and notifications, so those screens are not empty ----------
  const skylineTasks = await Task.find({ projectId: tower._id }).limit(3);
  for (const t of skylineTasks) {
    await Comment.create({ orgId: acmeId, projectId: tower._id, taskId: t._id, author: pavan._id, text: 'Please share the site photos before Friday.' });
    await Comment.create({ orgId: acmeId, projectId: tower._id, taskId: t._id, author: sana._id, text: 'Will upload them tomorrow morning.' });
  }
  await Notification.insertMany([
    { orgId: acmeId, userId: sana._id, type: 'TASK_ASSIGNED', message: 'You were assigned "Pour foundation"', link: `/projects/${tower._id}/board` },
    { orgId: acmeId, userId: sana._id, type: 'COMMENT_ADDED', message: 'New comment on "Pour foundation"', link: `/projects/${tower._id}/board` },
    { orgId: acmeId, userId: asha._id, type: 'APPROVAL_REQUESTED', message: 'New approval request: "100 bags of cement"', link: '/approvals' },
    { orgId: acmeId, userId: pavan._id, type: 'APPROVAL_REQUESTED', message: 'New approval request: "100 bags of cement"', link: '/approvals' },
  ]);

  return { password: DEMO_PASSWORD };
}
