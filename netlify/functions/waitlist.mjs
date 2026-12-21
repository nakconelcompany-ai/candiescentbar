import { createNetlifyHandler } from '../../server/adapters.js';
import { signupRoute } from '../../server/routes.js';

export const handler = createNetlifyHandler(signupRoute);
