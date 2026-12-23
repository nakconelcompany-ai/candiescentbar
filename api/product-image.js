import { createVercelHandler } from '../server/adapters.js';
import { productImageRoute } from '../server/routes.js';

export default createVercelHandler(productImageRoute);
