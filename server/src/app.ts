import cors from 'cors';
import express from 'express';
import { errorHandler, notFound } from './middleware/errorHandler';
import { requestLogger } from './middleware/requestLogger';
import { authRouter } from './modules/auth/auth.routes';
import { auditRouter } from './modules/audit/audit.routes';
import { organizationRouter } from './modules/organization/organization.routes';
import { approvalRouter } from './modules/approval/approval.routes';
import { contractorRouter } from './modules/contractor/contractor.routes';
import { dashboardRouter } from './modules/dashboard/dashboard.routes';
import { documentRouter } from './modules/document/document.routes';
import { notificationRouter } from './modules/notification/notification.routes';
import { expenseRouter } from './modules/expense/expense.routes';
import { inventoryRouter } from './modules/inventory/inventory.routes';
import { projectRouter } from './modules/project/project.routes';
import { taskRouter } from './modules/task/task.routes';
import { userRouter } from './modules/user/user.routes';
import { healthRouter } from './routes/health.routes';

export interface AppOptions {
  clientOrigin: string;
}

// Builds the Express app without listening, so Supertest can use it directly.
export function createApp({ clientOrigin }: AppOptions) {
  const app = express();
  app.disable('x-powered-by'); // do not advertise the framework

  app.use(requestLogger);
  app.use(cors({ origin: clientOrigin }));
  app.use(express.json());

  app.use('/api/health', healthRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/organizations', organizationRouter);
  app.use('/api/users', userRouter);
  app.use('/api/projects', projectRouter);
  app.use('/api/tasks', taskRouter);
  app.use('/api/inventory', inventoryRouter);
  app.use('/api/approvals', approvalRouter);
  app.use('/api/contractors', contractorRouter);
  app.use('/api/documents', documentRouter);
  app.use('/api/expenses', expenseRouter);
  app.use('/api/notifications', notificationRouter);
  app.use('/api/dashboard', dashboardRouter);
  app.use('/api/audit-logs', auditRouter);

  // These two must stay last.
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
