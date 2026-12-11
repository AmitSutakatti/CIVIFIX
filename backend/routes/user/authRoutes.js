import express from 'express';
import {
  signup,
  login,
  getMe,
  updateProfilePhoto,
  requestPasswordReset,
  confirmPasswordReset,
} from '../../controllers/user/authController.js';
import { registerContractor } from '../../controllers/user/contractorRegistrationController.js';
import { protect } from '../../middleware/authMiddleware.js';
import { upload, uploadCertificate } from '../../middleware/uploadMiddleware.js';
import { rateLimit } from 'express-rate-limit';

const router = express.Router();

const loginRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many login attempts. Please try again in 15 minutes.',
  },
});

const signupRateLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many registration attempts. Please try again in an hour.',
  },
});

const passwordResetRequestRateLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 3,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many reset requests. Please try again later.',
  },
});

const passwordResetConfirmRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many reset attempts. Please try again later.',
  },
});

router.post('/signup', signupRateLimit, signup);
router.post('/password-reset/request', passwordResetRequestRateLimit, requestPasswordReset);
router.post('/password-reset/confirm', passwordResetConfirmRateLimit, confirmPasswordReset);
router.post(
  '/contractor/register',
  uploadCertificate.single('degreeCertificate'),
  registerContractor
);
router.post('/login', loginRateLimit, login);
router.get('/me', protect, getMe);
router.put('/profile/photo', protect, upload.single('profilePhoto'), updateProfilePhoto);

export default router;
