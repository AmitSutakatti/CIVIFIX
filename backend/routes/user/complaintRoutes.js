import express from 'express';
import {
  createComplaint,
  getMyComplaints,
  getComplaint,
} from '../../controllers/user/complaintController.js';
import { generateComplaintDescription } from '../../controllers/user/complaintDescriptionController.js';
import { analyzeComplaintPhotos } from '../../controllers/user/complaintPhotoAnalysisController.js';
import { protect, requireActiveCitizen } from '../../middleware/authMiddleware.js';
import { upload } from '../../middleware/uploadMiddleware.js';
import { rateLimit } from 'express-rate-limit';

const router = express.Router();

const aiDescriptionRateLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many AI description requests. Please try again later.',
  },
});

const aiPhotoAnalysisRateLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many AI photo-check requests. Please try again later.',
  },
});

router.post(
  '/generate-description',
  protect,
  requireActiveCitizen,
  aiDescriptionRateLimit,
  generateComplaintDescription
);
router.post(
  '/analyze-photos',
  protect,
  requireActiveCitizen,
  aiPhotoAnalysisRateLimit,
  upload.array('images', 5),
  analyzeComplaintPhotos
);
router.post('/', protect, requireActiveCitizen, upload.array('images', 5), createComplaint);
router.get('/my', protect, getMyComplaints);
router.get('/:id', protect, getComplaint);

export default router;
