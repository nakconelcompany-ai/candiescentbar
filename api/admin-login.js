import { createVercelHandler } from '../server/adapters.js';
import { adminLoginRoute } from '../server/routes.js';

export default createVercelHandler(adminLoginRoute);
