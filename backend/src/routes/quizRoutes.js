import { Router } from 'express';
import {
  deleteQuiz,
  generateQuiz,
  getQuiz,
  getQuizAttemptReview,
  listQuizzes,
  submitQuiz,
} from '../controllers/quizController.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { requireAuth } from '../middleware/auth.js';
import { validateUuidParam } from '../middleware/validateUuid.js';

const router = Router();

router.use(requireAuth);

router.get('/', asyncHandler(listQuizzes));
router.post('/generate', asyncHandler(generateQuiz));
router.get('/:id', validateUuidParam('id'), asyncHandler(getQuiz));
router.post('/:id/submit', validateUuidParam('id'), asyncHandler(submitQuiz));
router.get(
  '/:id/attempts/:attemptId',
  validateUuidParam('id'),
  validateUuidParam('attemptId'),
  asyncHandler(getQuizAttemptReview)
);
router.delete('/:id', validateUuidParam('id'), asyncHandler(deleteQuiz));

export default router;
