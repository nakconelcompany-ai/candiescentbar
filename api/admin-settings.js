import { createVercelHandler } from '../server/adapters.js';
import { adminSettingsRoute } from '../server/routes.js';

export default createVercelHandler(adminSettingsRoute);
