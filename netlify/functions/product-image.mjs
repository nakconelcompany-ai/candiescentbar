import { createNetlifyHandler } from '../../server/adapters.js';
import { productImageRoute } from '../../server/routes.js';

export const handler = createNetlifyHandler(productImageRoute);
