import { createVercelHandler } from '../server/adapters.js';
import { adminSignupsRoute } from '../server/routes.js';

export default createVercelHandler(adminSignupsRoute);
