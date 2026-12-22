import { createNetlifyHandler } from '../../server/adapters.js';
import { paystackCheckoutRoute } from '../../server/routes.js';

export const handler = createNetlifyHandler(paystackCheckoutRoute);
