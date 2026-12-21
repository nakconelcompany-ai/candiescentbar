import { createNetlifyHandler } from '../../server/adapters.js';
import { adminReviewsRoute } from '../../server/routes.js';

export const handler = createNetlifyHandler(adminReviewsRoute);
