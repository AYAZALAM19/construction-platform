import { z } from 'zod';
import { email } from '../user/user.schema';

export const loginBody = z.object({ email, password: z.string().min(1) });
