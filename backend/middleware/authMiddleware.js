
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

    const totalStart = performance.now();

    let jwtTime = 0;
    let dbTime = 0;
    let blockCheckTime = 0;

    // Confirm that the authentication middleware is executing
    console.log(
        `[AUTH_MIDDLEWARE_HIT] ${req.method} ${req.originalUrl}`
    );

    try {
        let token;

        if (
            req.headers.authorization &&
            req.headers.authorization.startsWith('Bearer')
        ) {
            token = req.headers.authorization.split(' ')[1];
        }

        if (!token) {
            console.log('[AUTH_TIMING] Missing authorization token');

            return res.status(401).json({
                success: false,
                message: 'Not authorized to access this route',
            });
        }

        try {
            // 1. JWT verification timing
            let start = performance.now();

            const decoded = jwt.verify(
                token,
                process.env.JWT_SECRET
            );

            jwtTime = performance.now() - start;

            // 2. MongoDB user lookup timing
            start = performance.now();

            req.user = await User.findById(decoded.id)
                .select('-password +authTokenVersion');

            dbTime = performance.now() - start;

            if (!req.user) {
                console.log('[AUTH_TIMING] User not found');

                return res.status(401).json({
                    success: false,
                    message: 'User not found',
                });
            }

            if ((decoded.tokenVersion || 0) !== (req.user.authTokenVersion || 0)) {
                return res.status(401).json({
                    success: false,
                    message: 'Session expired. Please sign in again.',
                });
            }

            // 3. Citizen block-check timing
            start = performance.now();

            await clearExpiredCitizenBlock(req.user);

            const blocked = isCitizenBlocked(req.user);

            blockCheckTime = performance.now() - start;

            if (blocked) {
                console.log(
                    `[AUTH_TIMING] Status: 403 | ` +
                    `JWT: ${jwtTime.toFixed(2)}ms | ` +
                    `DB: ${dbTime.toFixed(2)}ms | ` +
                    `BlockCheck: ${blockCheckTime.toFixed(2)}ms | ` +
                    `Middleware: ${(performance.now() - totalStart).toFixed(2)}ms`
                );

                return res.status(403).json(
                    citizenBlockPayload(req.user)
                );
            }

            // 4. Successful authentication timing
            console.log(
                `[AUTH_TIMING] Status: 200 | ` +
                `JWT: ${jwtTime.toFixed(2)}ms | ` +
                `DB: ${dbTime.toFixed(2)}ms | ` +
                `BlockCheck: ${blockCheckTime.toFixed(2)}ms | ` +
                `Middleware: ${(performance.now() - totalStart).toFixed(2)}ms`
            );

            next();

        } catch (error) {
            console.log(
                `[AUTH_TIMING] Authentication error: ${error.message} | ` +
                `JWT: ${jwtTime.toFixed(2)}ms | ` +
                `DB: ${dbTime.toFixed(2)}ms`
            );

            return res.status(401).json({
                success: false,
                message: 'Not authorized, token failed',
            });
        }

    } catch (error) {
        console.error(
            `[AUTH_TIMING] Server error: ${error.message} | ` +
            `Total: ${(performance.now() - totalStart).toFixed(2)}ms`
        );

        res.status(500).json({
            success: false,
            message: 'Server error',
            error: error.message,
        });
    }
};


// Authorization middleware
export const authorize = (...roles) => {
    return (req, res, next) => {
        if (!roles.includes(req.user.role)) {
            return res.status(403).json({
                success: false,
                message: 'User role not authorized',
            });
        }

        next();
    };
};


// Active citizen middleware
export const requireActiveCitizen = (req, res, next) => {
    if (req.user.role !== 'user') {
        return res.status(403).json({
            success: false,
            message: 'Only citizens can access this route',
        });
    }

    if (isCitizenBlocked(req.user)) {
        return res.status(403).json(
            citizenBlockPayload(req.user)
        );
    }

    next();
};


// Eligible contractor middleware
export const requireEligibleContractor = async (req, res, next) => {
    try {
        if (req.user.role !== 'contractor') {
            return res.status(403).json({
                success: false,
                message: 'Only contractors can access this route',
            });
        }

        if (!isContractorPortalEligible(req.user)) {
            return res.status(403).json({
                success: false,
                message: 'Contractor is not eligible',
            });
        }

        next();

    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Server error',
            error: error.message,
        });
    }
};
