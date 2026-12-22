import { createNetlifyHandler } from '../../server/adapters.js';
import { paystackVerifyRoute } from '../../server/routes.js';

export const handler = createNetlifyHandler(paystackVerifyRoute);
