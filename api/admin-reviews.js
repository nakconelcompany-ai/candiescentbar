import { createVercelHandler } from '../server/adapters.js';
import { adminReviewsRoute } from '../server/routes.js';

export default createVercelHandler(adminReviewsRoute);
