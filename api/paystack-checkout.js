import { createVercelHandler } from '../server/adapters.js';
import { paystackCheckoutRoute } from '../server/routes.js';

export default createVercelHandler(paystackCheckoutRoute);
