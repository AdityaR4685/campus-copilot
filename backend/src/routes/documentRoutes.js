import { Router } from 'express';
import {
  deleteDocument,
  getDocumentDetails,
  getDocumentSignedUrl,
  listDocuments,
  uploadDocument,
} from '../controllers/documentController.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { requireAuth } from '../middleware/auth.js';
import { uploadSinglePdf } from '../middleware/upload.js';
import { validateUuidParam } from '../middleware/validateUuid.js';

const router = Router();

router.use(requireAuth);
router.get('/', asyncHandler(listDocuments));
router.post('/upload', uploadSinglePdf, asyncHandler(uploadDocument));
router.get('/:id', validateUuidParam('id'), asyncHandler(getDocumentDetails));
router.get('/:id/signed-url', validateUuidParam('id'), asyncHandler(getDocumentSignedUrl));
router.delete('/:id', validateUuidParam('id'), asyncHandler(deleteDocument));

export default router;
