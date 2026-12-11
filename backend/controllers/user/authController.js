import jwt from 'jsonwebtoken';
import User from '../../models/User.js';
import { contractorVerificationForClient } from '../../utils/contractorVerification.js';
import {
  citizenBlockPayload,
  clearExpiredCitizenBlock,
  isCitizenBlocked,
  REVIEW_CONFIG,
} from '../../utils/complaintReview.js';
import { isValidMobile, normalizePhone } from '../../utils/phone.js';
import { normalizeEmail } from '../../utils/email.js';
import { saveUpload } from '../../utils/imageStorage.js';
import { sendEmail } from '../../services/emailService.js';
import {
  generatePasswordResetCode,
  hashPasswordResetCode,
  isPasswordResetCodeValid,
} from '../../utils/passwordReset.js';

// Generate JWT Token
const generateToken = (user) => {
  return jwt.sign({ id: user._id, tokenVersion: user.authTokenVersion || 0 }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRE || '30d',
  });
};

const clearResetCode = (user) => {
  user.passwordResetCodeHash = undefined;
  user.passwordResetExpiresAt = undefined;
  user.passwordResetAttempts = 0;
};

const safeName = (name) =>
  String(name || '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);

const passwordResetEmailHtml = (name, code) => {
  const publicBaseUrl = (
    process.env.EMAIL_PUBLIC_BASE_URL || 'https://civifix-1.onrender.com'
  ).trim().replace(/\/+$/, '');
  const logoUrl = `${publicBaseUrl}/assets/civicfix-user-logo.png`;

  return `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:24px 12px;background:#f2f5fa;font-family:Arial,Helvetica,sans-serif;color:#203047;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;">
      <tr>
        <td align="center" style="padding:28px 24px;background:#103b64;">
          <img src="${logoUrl}" width="88" height="88" alt="CivicFix" style="display:block;width:88px;height:88px;border-radius:14px;background:#ffffff;object-fit:contain;">
          <p style="margin:14px 0 0;color:#ffffff;font-size:12px;font-weight:bold;letter-spacing:2px;">CIVICFIX ACCOUNT SECURITY</p>
        </td>
      </tr>
      <tr>
        <td style="padding:32px 28px 28px;">
          <p style="margin:0 0 8px;color:#516176;font-size:15px;">Hello ${name},</p>
          <h1 style="margin:0 0 14px;color:#103b64;font-size:25px;line-height:1.25;">Reset your password</h1>
          <p style="margin:0 0 22px;color:#516176;font-size:15px;line-height:1.6;">Use this one-time code to choose a new password for your CivicFix account.</p>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
            <tr>
              <td align="center" style="padding:18px 12px;border:1px solid #f4d28a;border-radius:12px;background:#fff8e8;">
                <span style="color:#103b64;font-size:32px;font-weight:bold;letter-spacing:9px;">${code}</span>
              </td>
            </tr>
          </table>
          <p style="margin:20px 0 8px;color:#516176;font-size:14px;line-height:1.6;">This code expires in <strong>10 minutes</strong>. If you didn’t request a reset, you can safely ignore this email.</p>
          <p style="margin:0;padding:14px 16px;border-left:4px solid #f5a623;background:#f7f9fc;color:#516176;font-size:13px;line-height:1.5;">For your security, never share this code. CivicFix will never ask you to send it to anyone.</p>
        </td>
      </tr>
      <tr>
        <td align="center" style="padding:18px 24px;background:#f7f9fc;color:#718096;font-size:12px;line-height:1.5;">
          This is an automated CivicFix account-security email. Please do not reply.
        </td>
      </tr>
    </table>
  </body>
</html>`;
};

// @desc    Register new user
// @route   POST /api/auth/signup
// @access  Public
export const signup = async (req, res) => {
  try {
    const { name, email, phone, password } = req.body;
    const normalizedName = typeof name === 'string' ? name.trim() : '';
    const emailLower = normalizeEmail(email);

    if (!normalizedName || !emailLower || typeof phone !== 'string' || !phone.trim() ||
      typeof password !== 'string' || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide name, email, phone number, and password',
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 8 characters',
      });
    }

    if (!isValidMobile(phone)) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid 10-digit mobile number',
      });
    }

    const userExists = await User.findOne({ email: emailLower });
    if (userExists) {
      return res.status(409).json({
        success: false,
        message: 'User already exists with this email',
      });
    }

    const normalized = normalizePhone(phone);
    const phoneAlreadyUsed = await User.exists({
      role: 'user',
      $or: [{ phoneNormalized: normalized }, { phone: { $regex: `${normalized}$` } }],
    });

    const awardBonus = !phoneAlreadyUsed;
    const bonusPoints = awardBonus ? REVIEW_CONFIG.registrationBonusPoints : 0;

    const user = await User.create({
      name: normalizedName,
      email: emailLower,
      phone: normalized,
      phoneNormalized: normalized,
      password,
      role: 'user',
      rewardPoints: bonusPoints,
      registrationBonusAwarded: awardBonus,
    });

    const token = generateToken(user);

    res.status(201).json({
      success: true,
      message: awardBonus
        ? `Registration successful. You received ${bonusPoints} CivicFix points.`
        : 'Registration successful. This phone number is already on an account, so no registration bonus was added.',
      data: {
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          profilePhotoUrl: user.profilePhotoUrl || null,
          role: user.role,
          rewardPoints: user.rewardPoints,
          registrationBonusAwarded: user.registrationBonusAwarded,
        },
        token,
        registrationBonus: {
          awarded: awardBonus,
          points: bonusPoints,
          reason: awardBonus
            ? 'Welcome bonus for first registration with this phone number'
            : 'Phone number already registered',
        },
      },
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'User already exists with this email',
      });
    }
    if (error.name === 'ValidationError') {
      return res.status(400).json({
        success: false,
        message: 'Please check the provided registration details',
      });
    }
    console.error('[Auth] Signup failed:', error);
    res.status(500).json({
      success: false,
      message: 'Error registering user',
    });
  }
};

// @desc    Login user
// @route   POST /api/auth/login
// @access  Public
export const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    // Validation
    if (typeof email !== 'string' || !email.trim() ||
      typeof password !== 'string' || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide email and password',
      });
    }

    // Check for user
    const user = await User.findOne({ email: normalizeEmail(email) })
      .select('+password +authTokenVersion');
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials',
      });
    }

    // Check password
    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials',
      });
    }

    await clearExpiredCitizenBlock(user);
    if (isCitizenBlocked(user)) {
      return res.status(403).json(citizenBlockPayload(user));
    }

    // Generate token
    const token = generateToken(user);

    // Populate municipal office if MUNICIPAL_OFFICER
    let populatedUser = user;
    if (user.role === 'MUNICIPAL_OFFICER') {
      populatedUser = await User.findById(user._id).populate('municipalOffice');
    }

    const userData = {
      id: populatedUser._id,
      name: populatedUser.name,
      email: populatedUser.email,
      phone: populatedUser.phone,
      profilePhotoUrl: populatedUser.profilePhotoUrl || null,
      role: populatedUser.role,
    };

    // Include municipal office info for MUNICIPAL_OFFICER
    if (populatedUser.role === 'MUNICIPAL_OFFICER' && populatedUser.municipalOffice) {
      userData.municipalOffice = {
        id: populatedUser.municipalOffice._id,
        name: populatedUser.municipalOffice.name,
        type: populatedUser.municipalOffice.type,
      };
    }

    if (populatedUser.role === 'contractor') {
      userData.contractorVerification = contractorVerificationForClient(populatedUser);
    }

    if (populatedUser.role === 'user') {
      userData.demeritPoints = populatedUser.demeritPoints || 0;
      userData.fakeComplaintCount = populatedUser.fakeComplaintCount || 0;
      userData.rewardPoints = populatedUser.rewardPoints || 0;
    }

    res.status(200).json({
      success: true,
      message: 'Login successful',
      data: {
        user: userData,
        token,
      },
    });
  } catch (error) {
    console.error('[Auth] Login failed:', error);
    res.status(500).json({
      success: false,
      message: 'Error logging in',
    });
  }
};

export const requestPasswordReset = async (req, res) => {
  try {
    console.info('[Auth] Password reset request received');
    const email = normalizeEmail(req.body?.email);
    if (!email) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid email address',
      });
    }

    const user = await User.findOne({ email, role: 'user' })
      .select('+passwordResetCodeHash +passwordResetExpiresAt +passwordResetAttempts');
    if (!user) {
      console.info('[Auth] Password reset skipped: no matching citizen account');
      return res.status(200).json({
        success: true,
        message: 'If an account exists for that email, a reset code will be sent.',
      });
    }

    const code = generatePasswordResetCode();
    user.passwordResetCodeHash = hashPasswordResetCode(
      email,
      code,
      process.env.JWT_SECRET
    ).toString('hex');
    user.passwordResetExpiresAt = new Date(Date.now() + 10 * 60 * 1000);
    user.passwordResetAttempts = 0;
    await user.save();

    const escapedName = safeName(user.name);
    const delivery = await sendEmail(
      email,
      'CivicFix password reset code',
      passwordResetEmailHtml(escapedName, code),
      `Hello ${user.name}, your CivicFix password reset code is ${code}. It expires in 10 minutes. If you did not request this, ignore this email.`,
      { emailJsTemplateId: process.env.EMAILJS_PASSWORD_RESET_TEMPLATE_ID?.trim() || '' }
    );

    if (!delivery.success) {
      console.error('[Auth] Password reset email was not accepted by the mail provider');
      clearResetCode(user);
      await user.save();
      return res.status(503).json({
        success: false,
        message: 'Password reset email is temporarily unavailable. Please try again later.',
      });
    }

    console.info('[Auth] Password reset email accepted by the mail provider');
    return res.status(200).json({
      success: true,
      message: 'If an account exists for that email, a reset code will be sent.',
    });
  } catch (error) {
    console.error('[Auth] Password reset request failed:', error);
    return res.status(500).json({
      success: false,
      message: 'Could not start password reset. Please try again later.',
    });
  }
};

export const confirmPasswordReset = async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);
    const { code, password } = req.body || {};
    if (!email || typeof code !== 'string' || !/^\d{6}$/.test(code) ||
      typeof password !== 'string' || password.length < 8) {
      return res.status(400).json({
        success: false,
        message: 'Enter the six-digit code and a password of at least 8 characters.',
      });
    }

    const user = await User.findOne({ email, role: 'user' })
      .select('+password +authTokenVersion +passwordResetCodeHash +passwordResetExpiresAt +passwordResetAttempts');

    if (!user?.passwordResetCodeHash || !user.passwordResetExpiresAt ||
      user.passwordResetExpiresAt.getTime() <= Date.now()) {
      if (user?.passwordResetCodeHash) {
        clearResetCode(user);
        await user.save();
      }
      return res.status(400).json({
        success: false,
        message: 'The reset code is invalid or expired. Request a new code.',
      });
    }

    if ((user.passwordResetAttempts || 0) >= 5) {
      clearResetCode(user);
      await user.save();
      return res.status(429).json({
        success: false,
        message: 'Too many incorrect codes. Request a new reset code.',
      });
    }

    const codeIsValid = isPasswordResetCodeValid(
      email,
      code,
      user.passwordResetCodeHash,
      process.env.JWT_SECRET
    );

    if (!codeIsValid) {
      user.passwordResetAttempts = (user.passwordResetAttempts || 0) + 1;
      if (user.passwordResetAttempts >= 5) clearResetCode(user);
      await user.save();
      return res.status(400).json({
        success: false,
        message: 'The reset code is invalid or expired. Request a new code.',
      });
    }

    user.password = password;
    user.authTokenVersion = (user.authTokenVersion || 0) + 1;
    clearResetCode(user);
    await user.save();

    return res.status(200).json({
      success: true,
      message: 'Password updated. Please sign in with your new password.',
    });
  } catch (error) {
    console.error('[Auth] Password reset confirmation failed:', error);
    return res.status(500).json({
      success: false,
      message: 'Could not reset password. Please try again later.',
    });
  }
};

// @desc    Get current user
// @route   GET /api/auth/me
// @access  Private
export const getMe = async (req, res) => {
  try {
    const user = req.user;
    if (user.role === 'MUNICIPAL_OFFICER') {
      await user.populate({ path: 'municipalOffice', select: 'name type' });
    }

    const userData = {
      id: user._id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      profilePhotoUrl: user.profilePhotoUrl || null,
      role: user.role,
    };

    // Include municipal office info for MUNICIPAL_OFFICER
    if (user.role === 'MUNICIPAL_OFFICER' && user.municipalOffice) {
      userData.municipalOffice = {
        id: user.municipalOffice._id,
        name: user.municipalOffice.name,
        type: user.municipalOffice.type,
      };
    }

    if (user.role === 'contractor') {
      userData.contractorVerification = contractorVerificationForClient(user);
    }

    if (user.role === 'user') {
      userData.demeritPoints = user.demeritPoints || 0;
      userData.fakeComplaintCount = user.fakeComplaintCount || 0;
      userData.rewardPoints = user.rewardPoints || 0;
    }

    res.status(200).json({
      success: true,
      data: {
        user: userData,
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching user',
      error: error.message,
    });
  }
};

// @desc    Update current user's profile photo
// @route   PUT /api/auth/profile/photo
// @access  Private
export const updateProfilePhoto = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'Please select a profile photo to upload',
      });
    }

    const storedPhoto = await saveUpload(req.file, 'profiles');
    if (!storedPhoto?.url) {
      throw new Error('The profile photo could not be stored');
    }

    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found',
      });
    }

    user.profilePhotoUrl = storedPhoto.url;
    await user.save();

    return res.status(200).json({
      success: true,
      message: 'Profile photo updated successfully',
      data: {
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          profilePhotoUrl: user.profilePhotoUrl,
          role: user.role,
        },
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Error updating profile photo',
      error: error.message,
    });
  }
};
