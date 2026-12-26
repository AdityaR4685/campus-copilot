import multer from 'multer';
import { env } from '../config/env.js';
import { badRequest } from '../utils/errors.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: env.maxFileSizeBytes,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const isPdfMime =
      file.mimetype === 'application/pdf' || file.mimetype === 'application/x-pdf';
    const isPdfName = file.originalname?.toLowerCase().endsWith('.pdf');
    if (!isPdfMime && !isPdfName) {
      return cb(badRequest('Only PDF files (.pdf) are allowed.'));
    }
    return cb(null, true);
  },
});

export function uploadSinglePdf(req, res, next) {
  upload.single('file')(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(
          badRequest(`File exceeds the maximum upload limit of ${env.maxFileSizeMb} MB.`)
        );
      }
      return next(badRequest(`Upload error: ${err.message}`));
    }
    return next(err);
  });
}
