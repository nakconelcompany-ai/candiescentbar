import { createNetlifyHandler } from '../../server/adapters.js';
import { adminSettingsRoute } from '../../server/routes.js';

export const handler = createNetlifyHandler(adminSettingsRoute);
