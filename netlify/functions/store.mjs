import { createNetlifyHandler } from '../../server/adapters.js';
import { publicStoreRoute } from '../../server/routes.js';

export const handler = createNetlifyHandler(publicStoreRoute);
