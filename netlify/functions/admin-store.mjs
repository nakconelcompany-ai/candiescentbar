import { createNetlifyHandler } from '../../server/adapters.js';
import { adminStoreRoute } from '../../server/routes.js';

export const handler = createNetlifyHandler(adminStoreRoute);
