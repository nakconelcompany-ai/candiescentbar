import { createVercelHandler } from '../server/adapters.js';
import { paystackVerifyRoute } from '../server/routes.js';

export default createVercelHandler(paystackVerifyRoute);
