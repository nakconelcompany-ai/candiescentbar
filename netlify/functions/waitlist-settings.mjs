import { createNetlifyHandler } from '../../server/adapters.js';
import { publicSettingsRoute } from '../../server/routes.js';

export const handler = createNetlifyHandler(publicSettingsRoute);
