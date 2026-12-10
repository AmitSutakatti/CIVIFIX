
import jwt from 'jsonwebtoken';
import { performance } from 'node:perf_hooks';

import User from '../models/User.js';
import { isContractorPortalEligible } from '../utils/contractorVerification.js';
import {
  citizenBlockPayload,
  clearExpiredCitizenBlock,
  isCitizenBlocked,
} from '../utils/complaintReview.js';

export const protect = async (req, res, next) => {
  const middlewareStart = performance.now();

  let jwtMs = 0;
  let dbMs = 0;
  let blockMs = 0;
  let stage = 'token-check';

  // Only measure the endpoint currently being investigated.
  const shouldMeasure = req.method === 'GET' &&
    req.path === '/api/auth/me';

  const logTiming = (status) => {
    if (!shouldMeasure) return;

    const totalMs = performance.now() - middlewareStart;

    console.log(
      `[AUTH_TIMING] Status: ${status} | ` +
      `JWT: ${jwtMs.toFixed(2)}ms | ` +
      `DB: ${dbMs.toFixed(2)}ms | ` +
      `BlockCheck: ${blockMs.toFixed(2)}ms | ` +
      `Middleware: ${totalMs.toFixed(2)}ms | ` +
      `Stage: ${stage}`
    );
  };

  try {
    let token;

    if (
      req.headers.authorization &&
      req.headers.authorization.startsWith('Bearer')
    ) {
      token = req.headers.authorization.split(' ')[1];
    }

    if (!token) {
      logTiming(401);

      return res.status(401).json({
        success: false,
        message: 'Not authorized to access this route',
      });
    }

    try {
      // 1. Measure JWT verification
      stage = 'jwt';

      const jwtStart = performance.now();

      const decoded = jwt.verify(
        token,
        process.env.JWT_SECRET
      );

      jwtMs = performance.now() - jwtStart;

      // 2. Measure MongoDB user lookup
      stage = 'database';

      const dbStart = performance.now();

      req.user = await User.findById(decoded.id)
        .select('-password');

      dbMs = performance.now() - dbStart;

      if (!req.user) {
        logTiming(401);

        return res.status(401).json({
          success: false,
          message: 'User not found',
        });
      }

      // 3. Measure citizen block checks
      stage = 'block-check';

      const blockStart = performance.now();

      await clearExpiredCitizenBlock(req.user);

      if (isCitizenBlocked(req.user)) {
        blockMs = performance.now() - blockStart;

        logTiming(403);

        return res.status(403).json(
          citizenBlockPayload(req.user)
        );
      }

      blockMs = performance.now() - blockStart;

      // 4. Log successful middleware timing
      stage = 'complete';

      logTiming(200);

      next();

    } catch (error) {
      logTiming(401);

      return res.status(401).json({
        success: false,
        message: 'Not authorized, token failed',
      });
    }

  } catch (error) {
    logTiming(500);

    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message,
    });
  }
};

export const authorize = (...roles) => {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `User role '${req.user.role}' is not authorized to access this route`,
      });
    }

    next();
  };
};

/** Citizens with an active fake-report block cannot access protected APIs. */
export const requireActiveCitizen = (req, res, next) => {
  if (req.user.role !== 'user') {
    return next();
  }

  if (isCitizenBlocked(req.user)) {
    return res.status(403).json(citizenBlockPayload(req.user));
  }

  next();
};

/** Block contractors until municipal workflow reaches eligible. */
export const requireEligibleContractor = (req, res, next) => {
  if (req.user.role !== 'contractor') {
    return next();
  }

  if (!isContractorPortalEligible(req.user)) {
    return res.status(403).json({
      success: false,
      code: 'CONTRACTOR_NOT_ELIGIBLE',
      message:
        'Your contractor account is not active yet. Finish municipal verification and your scheduled appointment.',
      verificationStatus:
        req.user.contractorVerification?.status || null,
    });
  }

  next();
};
