import { createVercelHandler } from '../server/adapters.js';
import { adminStoreRoute } from '../server/routes.js';

export default createVercelHandler(adminStoreRoute);
