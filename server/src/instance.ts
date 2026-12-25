import { randomUUID } from 'node:crypto';

// Tells running copies of the server apart.
export const INSTANCE_ID = randomUUID().slice(0, 8);
