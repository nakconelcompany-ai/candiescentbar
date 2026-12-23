import { createVercelHandler } from '../server/adapters.js';
import { adminProductImagesRoute } from '../server/routes.js';

export default createVercelHandler(adminProductImagesRoute);
