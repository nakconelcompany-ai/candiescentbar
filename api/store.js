import { createVercelHandler } from '../server/adapters.js';
import { publicStoreRoute } from '../server/routes.js';

export default createVercelHandler(publicStoreRoute);
