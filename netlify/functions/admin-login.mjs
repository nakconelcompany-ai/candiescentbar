import { createNetlifyHandler } from '../../server/adapters.js';
import { adminLoginRoute } from '../../server/routes.js';

export const handler = createNetlifyHandler(adminLoginRoute);
