import { createVercelHandler } from '../server/adapters.js';
import { signupRoute } from '../server/routes.js';

export default createVercelHandler(signupRoute);
