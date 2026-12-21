import { createVercelHandler } from '../server/adapters.js';
import { publicSettingsRoute } from '../server/routes.js';

export default createVercelHandler(publicSettingsRoute);
