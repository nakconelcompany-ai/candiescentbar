import { createNetlifyHandler } from '../../server/adapters.js';
import { adminSignupsRoute } from '../../server/routes.js';

export const handler = createNetlifyHandler(adminSignupsRoute);
