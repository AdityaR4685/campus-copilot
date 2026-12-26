import { Router } from 'express';
import { generateSummary } from '../controllers/summaryController.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.post('/generate', requireAuth, asyncHandler(generateSummary));

export default router;
