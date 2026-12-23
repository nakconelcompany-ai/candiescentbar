import { createNetlifyHandler } from '../../server/adapters.js';
import { adminProductImagesRoute } from '../../server/routes.js';

export const handler = createNetlifyHandler(adminProductImagesRoute);
