import { Router } from 'express';
import {
  createConversation,
  deleteConversation,
  getConversation,
  listConversations,
  sendChatMessage,
  streamChatMessage,
  updateConversation,
} from '../controllers/chatController.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { requireAuth } from '../middleware/auth.js';
import { validateUuidParam } from '../middleware/validateUuid.js';

const router = Router();

router.get('/conversations', requireAuth, asyncHandler(listConversations));
router.post('/conversations', requireAuth, asyncHandler(createConversation));
router.get('/conversations/:id', requireAuth, validateUuidParam('id'), asyncHandler(getConversation));
router.patch('/conversations/:id', requireAuth, validateUuidParam('id'), asyncHandler(updateConversation));
router.delete('/conversations/:id', requireAuth, validateUuidParam('id'), asyncHandler(deleteConversation));

router.post('/chat', requireAuth, asyncHandler(sendChatMessage));
router.post('/chat/stream', requireAuth, asyncHandler(streamChatMessage));

export default router;
