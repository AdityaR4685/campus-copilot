import { Router } from 'express';
import {
  deleteSummary,
  generateSummary,
  getSummary,
  listSummaries,
} from '../controllers/summaryController.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { requireAuth } from '../middleware/auth.js';
import { validateUuidParam } from '../middleware/validateUuid.js';

export function createSummaryRouter({
  authMiddleware = requireAuth,
  controller = {
    listSummaries,
    generateSummary,
    getSummary,
    deleteSummary,
  },
} = {}) {
  const router = Router();

  router.use(authMiddleware);

  router.get('/', asyncHandler(controller.listSummaries));
  router.post('/generate', asyncHandler(controller.generateSummary));
  router.get('/:id', validateUuidParam('id'), asyncHandler(controller.getSummary));
  router.delete('/:id', validateUuidParam('id'), asyncHandler(controller.deleteSummary));

  return router;
}

export default createSummaryRouter();
