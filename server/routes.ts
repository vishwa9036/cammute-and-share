import crypto from 'crypto';
import fs from 'fs';
import bcrypt from 'bcryptjs';
import { Express, Response } from 'express';
import {
  AuthedRequest,
  clearSessionCookie,
  requireAuth,
  requireRole,
  sanitizeUser,
  setSessionCookie,
  signToken,
} from './auth.ts';
import { calculateRewardTier, db, generateReferralCode } from './db.ts';
import {
  computeRideMatch,
  estimateCo2SavedKg,
  estimateTravelMinutes,
  haversineDistanceKm,
} from './matching.ts';
import { emitGlobalEvent, emitRideEvent, emitUserNotification } from './socket.ts';
import {
  deletePrivateDocIfExists,
  DriverDocType,
  IncomingDocPayload,
  resolvePrivateDocPath,
  savePrivateDriverDocument,
} from './uploads.ts';

function isDriverApproved(status?: string | null): boolean {
  return status === 'approved' || status === 'verified';
}

function normalizeVerificationStatus(status?: string | null): 'pending' | 'approved' | 'rejected' {
  if (status === 'approved' || status === 'verified') return 'approved';
  if (status === 'rejected') return 'rejected';
  return 'pending';
}

function isAdultDateOfBirth(dobRaw: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dobRaw.trim())) return false;
  const dob = new Date(`${dobRaw.trim()}T00:00:00Z`);
  if (Number.isNaN(dob.getTime())) return false;
  const now = new Date();
  let age = now.getUTCFullYear() - dob.getUTCFullYear();
  const mDiff = now.getUTCMonth() - dob.getUTCMonth();
  if (mDiff < 0 || (mDiff === 0 && now.getUTCDate() < dob.getUTCDate())) {
    age--;
  }
  return age >= 18 && age <= 100;
}

function sanitizeDriverDoc(doc: any): Record<string, any> {
  if (!doc) return {};
  const { storageKey: _hidden, ...safe } = doc;
  return safe;
}

function sanitizeDriverRecord(driver: any): any {
  if (!driver) return null;
  return {
    ...driver,
    verifiedStatus: normalizeVerificationStatus(driver.verifiedStatus),
    isOnline: Boolean(driver.isOnline),
  };
}

function normalizePhoneDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits;
}

function isValidMobileNumber(raw: string): boolean {
  const digits = raw.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 15;
}

function getVerificationServiceConfig() {
  const resendKey = process.env.RESEND_API_KEY?.trim() || '';
  const emailFrom = process.env.EMAIL_FROM?.trim() || '';
  const twilioSid = process.env.TWILIO_ACCOUNT_SID?.trim() || '';
  const twilioToken = process.env.TWILIO_AUTH_TOKEN?.trim() || '';
  const twilioFrom = process.env.TWILIO_FROM_NUMBER?.trim() || '';

  const emailConfigured = Boolean(resendKey && emailFrom);
  const smsConfigured = Boolean(twilioSid && twilioToken && twilioFrom);
  const missingConfig: string[] = [];

  if (!emailConfigured) {
    missingConfig.push('RESEND_API_KEY & EMAIL_FROM (Email verification)');
  }
  if (!smsConfigured) {
    missingConfig.push('TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN & TWILIO_FROM_NUMBER (SMS verification)');
  }

  return {
    emailConfigured,
    smsConfigured,
    configured: emailConfigured || smsConfigured,
    missingConfig,
    resendKey,
    emailFrom,
    twilioSid,
    twilioToken,
    twilioFrom,
  };
}

async function findUserByIdentifier(identifier: string): Promise<any | null> {
  const clean = identifier.trim();
  if (!clean) return null;
  if (clean.includes('@')) {
    return db.findOne('users', { email: clean.toLowerCase() });
  }
  const targetPhone = normalizePhoneDigits(clean);
  if (targetPhone.length < 10) return null;
  const users = await db.find('users');
  return users.find((u) => normalizePhoneDigits(String(u.phone || '')) === targetPhone) || null;
}

async function dispatchRealResetOtp(user: any, code: string): Promise<'email' | 'sms'> {
  const cfg = getVerificationServiceConfig();
  if (cfg.emailConfigured && user.email) {
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: cfg.emailFrom,
        to: [user.email],
        subject: 'CommuteShare Password Reset Verification Code',
        text: `Your CommuteShare verification code is ${code}. It expires in 15 minutes. If you did not request this, ignore this email.`,
      }),
    });
    if (!resp.ok) {
      throw new Error('Failed to deliver verification email via configured provider');
    }
    return 'email';
  }

  if (cfg.smsConfigured && user.phone) {
    const basicAuth = Buffer.from(`${cfg.twilioSid}:${cfg.twilioToken}`).toString('base64');
    const body = new URLSearchParams({
      To: user.phone,
      From: cfg.twilioFrom,
      Body: `CommuteShare password reset code: ${code}. Valid for 15 minutes.`,
    });
    const resp = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(cfg.twilioSid)}/Messages.json`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${basicAuth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: body.toString(),
      }
    );
    if (!resp.ok) {
      throw new Error('Failed to deliver verification SMS via configured provider');
    }
    return 'sms';
  }

  throw new Error('No real verification delivery channel is configured for this account');
}

function isValidUrlOrLocalAsset(url: string): boolean {
  if (!url) return true;
  if (url.startsWith('/src/assets/') || url.startsWith('/api/driver/documents/')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

async function evaluateCouponServer(
  codeRaw: string,
  userId: string,
  originalAmount: number
): Promise<{
  valid: boolean;
  error?: string;
  coupon?: any;
  discountAmount: number;
}> {
  const code = typeof codeRaw === 'string' ? codeRaw.trim().toUpperCase() : '';
  if (!code) {
    return { valid: false, error: 'Please enter a coupon code', discountAmount: 0 };
  }

  const coupon = await db.findOne('coupons', { code });
  if (!coupon) {
    return { valid: false, error: 'Coupon code not found', discountAmount: 0 };
  }

  const today = new Date().toISOString().slice(0, 10);
  if (!coupon.isActive) {
    return { valid: false, error: 'This coupon is currently inactive', discountAmount: 0 };
  }
  if (coupon.startDate && today < coupon.startDate) {
    return { valid: false, error: `Coupon starts on ${coupon.startDate}`, discountAmount: 0 };
  }
  if (coupon.expiryDate && today > coupon.expiryDate) {
    return { valid: false, error: 'This coupon has expired', discountAmount: 0 };
  }
  if (coupon.usedCount >= coupon.usageLimit) {
    return { valid: false, error: 'Coupon usage limit reached', discountAmount: 0 };
  }
  if (originalAmount < (coupon.minBookingAmount || 0)) {
    return {
      valid: false,
      error: `Minimum booking amount of ₹${coupon.minBookingAmount} required`,
      discountAmount: 0,
    };
  }

  if (coupon.category === 'welcome') {
    const user = await db.findById('users', userId);
    if (user?.welcomeCouponClaimed) {
      return { valid: false, error: 'Welcome offer is valid only on your first eligible ride', discountAmount: 0 };
    }
    const priorBookings = await db.find('bookings', {
      passengerId: userId,
      status: { $in: ['confirmed', 'completed'] },
    });
    if (priorBookings.length > 0) {
      return { valid: false, error: 'WELCOME20 is only valid for your first eligible ride', discountAmount: 0 };
    }
  }

  if (coupon.onePerUser) {
    const existing = await db.findOne('couponredemptions', {
      couponCode: code,
      userId,
    });
    if (existing) {
      return { valid: false, error: 'You have already redeemed this coupon', discountAmount: 0 };
    }
  }

  let discount =
    coupon.discountType === 'percentage'
      ? Math.round((originalAmount * coupon.discountValue) / 100)
      : Number(coupon.discountValue);

  discount = Math.min(discount, Number(coupon.maxDiscount || discount), originalAmount);
  discount = Math.max(0, discount);

  return { valid: true, coupon, discountAmount: discount };
}

async function awardRewardPoints(userId: string, points: number, description: string, referenceId = ''): Promise<void> {
  if (points <= 0) return;
  const user = await db.findById('users', userId);
  if (!user) return;
  const newPoints = (Number(user.rewardPoints) || 0) + points;
  const newTier = calculateRewardTier(newPoints);
  await db.updateById('users', userId, { rewardPoints: newPoints, rewardTier: newTier });
  await db.create('rewards', {
    userId,
    type: 'earn',
    points,
    description,
    referenceId,
  });
}

async function getAdminPasscodeState(): Promise<{
  envConfigured: boolean;
  claimedInDb: boolean;
  storedHash: string | null;
}> {
  const envPass = process.env.ADMIN_PASSCODE?.trim() || '';
  if (envPass) {
    return { envConfigured: true, claimedInDb: true, storedHash: null };
  }
  const cfg = await db.findOne('systemconfigs', { key: 'adminPasscodeHash' });
  return {
    envConfigured: false,
    claimedInDb: !!cfg?.value,
    storedHash: cfg?.value || null,
  };
}

export function registerApiRoutes(app: Express): void {
  // Health check
  app.get('/api/health', async (_req, res) => {
    res.json({
      status: 'ok',
      database: db.isMongoConnected() ? 'mongodb' : 'local-persistent-store',
      timestamp: new Date().toISOString(),
    });
  });

  // ==========================================
  // AUTHENTICATION ROUTES
  // ==========================================
  app.get('/api/auth/verification-status', (_req, res) => {
    const cfg = getVerificationServiceConfig();
    res.json({
      configured: cfg.configured,
      emailConfigured: cfg.emailConfigured,
      smsConfigured: cfg.smsConfigured,
      missingConfig: cfg.missingConfig,
    });
  });

  app.post('/api/auth/register', async (req, res) => {
    try {
      const { name, email, password, confirmPassword, acceptTerms, phone, role, referralCode, vehicle } =
        req.body || {};
      if (
        typeof name !== 'string' ||
        typeof email !== 'string' ||
        typeof password !== 'string' ||
        typeof phone !== 'string'
      ) {
        res.status(400).json({ error: 'Full name, mobile number, email, and password are required' });
        return;
      }

      const cleanName = name.trim();
      const cleanEmail = email.trim().toLowerCase();
      const cleanPhone = phone.trim();
      const normalizedPhone = normalizePhoneDigits(cleanPhone);

      if (cleanName.length < 2) {
        res.status(400).json({ error: 'Full name must be at least 2 characters' });
        return;
      }
      if (!isValidMobileNumber(cleanPhone)) {
        res.status(400).json({ error: 'Please enter a valid 10 to 15 digit mobile number' });
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        res.status(400).json({ error: 'Please enter a valid email address' });
        return;
      }
      if (password.length < 6) {
        res.status(400).json({ error: 'Password must be at least 6 characters' });
        return;
      }
      if (typeof confirmPassword === 'string' && password !== confirmPassword) {
        res.status(400).json({ error: 'Password and confirm password do not match' });
        return;
      }
      if (acceptTerms === false) {
        res.status(400).json({ error: 'You must agree to the Terms and Conditions' });
        return;
      }

      const existingEmail = await db.findOne('users', { email: cleanEmail });
      if (existingEmail) {
        res.status(409).json({ error: 'An account with this email address already exists' });
        return;
      }

      const allUsers = await db.find('users');
      const existingPhone = allUsers.find((u) => normalizePhoneDigits(String(u.phone || '')) === normalizedPhone);
      if (existingPhone) {
        res.status(409).json({ error: 'An account with this mobile number already exists' });
        return;
      }

      const selectedRole = role === 'driver' ? 'driver' : 'passenger';
      const passwordHash = await bcrypt.hash(password, 10);

      let uniqueRef = generateReferralCode(cleanName);
      while (await db.findOne('users', { referralCode: uniqueRef })) {
        uniqueRef = generateReferralCode(cleanName);
      }

      let referrer: any = null;
      if (typeof referralCode === 'string' && referralCode.trim()) {
        const refInput = referralCode.trim().toUpperCase();
        referrer = await db.findOne('users', { referralCode: refInput });
        if (
          !referrer ||
          referrer.email === cleanEmail ||
          normalizePhoneDigits(String(referrer.phone || '')) === normalizedPhone
        ) {
          res.status(400).json({ error: 'Invalid or ineligible referral code' });
          return;
        }
      }

      const user = await db.create('users', {
        name: cleanName,
        email: cleanEmail,
        passwordHash,
        phone: cleanPhone,
        phoneNormalized: normalizedPhone,
        role: selectedRole,
        avatarUrl: '',
        preferredLanguage: 'en',
        preferredTheme: 'light',
        referralCode: uniqueRef,
        referredBy: referrer ? referrer._id : null,
        walletCredits: 0,
        rewardPoints: 50,
        rewardTier: 'Bronze',
        emergencyContact: { name: '', phone: '', relation: '' },
        welcomeCouponClaimed: false,
        isSuspended: false,
      });

      await db.create('rewards', {
        userId: user._id,
        type: 'earn',
        points: 50,
        description: 'Welcome registration bonus points',
        referenceId: user._id,
      });

      if (referrer) {
        await db.create('referrals', {
          referrerId: referrer._id,
          referredUserId: user._id,
          referralCode: referrer.referralCode,
          rewardAmount: 50,
          status: 'pending',
          creditedAt: null,
        });
        await emitUserNotification(referrer._id, {
          type: 'referral_reward',
          title: 'Friend Joined via Your Referral',
          message: `${cleanName} registered with ${referrer.referralCode}. You both earn ₹50 once they complete their first ride!`,
        });
      }

      let driverProfile: any = null;
      let vehicleRecord: any = null;
      if (selectedRole === 'driver') {
        const licenseNumber =
          typeof vehicle?.licenseNumber === 'string' && vehicle.licenseNumber.trim()
            ? vehicle.licenseNumber.trim().toUpperCase()
            : `DL-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

        driverProfile = await db.create('drivers', {
          userId: user._id,
          licenseNumber,
          verifiedStatus: 'pending',
          totalTrips: 0,
          totalEarnings: 0,
          ratingAverage: 5.0,
          ratingCount: 0,
          bio: 'CommuteShare registered driver',
          liveLocationSharing: false,
          lastLocation: { lat: null, lng: null, updatedAt: null },
        });

        if (vehicle && typeof vehicle.make === 'string' && vehicle.make.trim()) {
          vehicleRecord = await db.create('vehicles', {
            driverId: driverProfile._id,
            userId: user._id,
            make: vehicle.make.trim(),
            model: String(vehicle.model || 'Sedan').trim(),
            color: String(vehicle.color || 'Silver').trim(),
            plateNumber: String(vehicle.plateNumber || `KA01CS${Math.floor(1000 + Math.random() * 9000)}`)
              .trim()
              .toUpperCase(),
            seatsCapacity: Math.min(7, Math.max(1, Number(vehicle.seatsCapacity) || 4)),
            fuelType: ['petrol', 'diesel', 'ev', 'hybrid'].includes(vehicle.fuelType) ? vehicle.fuelType : 'petrol',
          });
        }
      }

      await emitUserNotification(user._id, {
        type: 'registration',
        title: 'Welcome to CommuteShare!',
        message: 'Your WELCOME20 coupon (20% off first eligible ride) and 50 reward points are ready.',
        metadata: { couponCode: 'WELCOME20' },
      });

      const token = signToken({ userId: user._id, role: user.role, email: user.email }, '7d');
      setSessionCookie(res, token, false);
      res.status(201).json({
        token,
        user: sanitizeUser(user),
        driver: driverProfile,
        vehicles: vehicleRecord ? [vehicleRecord] : [],
        isNewRegistration: true,
      });
    } catch (err: any) {
      console.error('Register error:', err);
      res.status(500).json({ error: 'Registration failed. Please try again.' });
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    try {
      const { identifier, email, password, rememberMe, portal } = req.body || {};
      const rawId = typeof identifier === 'string' ? identifier : typeof email === 'string' ? email : '';
      if (!rawId.trim() || typeof password !== 'string' || !password) {
        res.status(400).json({ error: 'Mobile number or email and password are required' });
        return;
      }

      const user = await findUserByIdentifier(rawId);
      if (!user) {
        res.status(401).json({ error: 'Invalid mobile number/email or password' });
        return;
      }
      if (user.isSuspended) {
        res.status(403).json({ error: 'This account has been suspended by an administrator' });
        return;
      }

      const ok = await bcrypt.compare(password, user.passwordHash);
      if (!ok) {
        res.status(401).json({ error: 'Invalid mobile number/email or password' });
        return;
      }

      if (portal === 'customer' && user.role === 'driver') {
        res.status(403).json({
          error: 'This is a Driver account. Please sign in through the Driver Login portal.',
          requiredPortal: 'driver',
        });
        return;
      }

      const driverRaw = user.role === 'driver' ? await db.findOne('drivers', { userId: user._id }) : null;
      const driver = sanitizeDriverRecord(driverRaw);
      const vehicles = user.role === 'driver' ? await db.find('vehicles', { userId: user._id }) : [];
      const token = signToken(
        { userId: user._id, role: user.role, email: user.email },
        rememberMe ? '30d' : '24h'
      );
      setSessionCookie(res, token, Boolean(rememberMe));

      res.json({
        token,
        user: sanitizeUser(user),
        driver,
        vehicles,
      });
    } catch (err) {
      console.error('Login error:', err);
      res.status(500).json({ error: 'Login failed' });
    }
  });

  app.post('/api/auth/logout', (_req, res) => {
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  // Server-issued sample demonstration session (avoids hardcoded passwords in frontend)
  app.post('/api/auth/demo-session', async (req, res) => {
    try {
      const { account } = req.body || {};
      const email =
        account === 'driver' ? 'arjun.driver@commuteshare.demo' : 'kavya.passenger@commuteshare.demo';
      const user = await db.findOne('users', { email });
      if (!user) {
        res.status(404).json({ error: 'Sample account not available' });
        return;
      }
      const driver = user.role === 'driver' ? await db.findOne('drivers', { userId: user._id }) : null;
      const vehicles = user.role === 'driver' ? await db.find('vehicles', { userId: user._id }) : [];
      const token = signToken({ userId: user._id, role: user.role, email: user.email }, '24h');
      setSessionCookie(res, token, false);
      res.json({
        token,
        user: sanitizeUser(user),
        driver,
        vehicles,
      });
    } catch {
      res.status(500).json({ error: 'Unable to start sample session' });
    }
  });

  app.post('/api/auth/forgot-password', async (req, res) => {
    try {
      const { identifier, email } = req.body || {};
      const rawId = typeof identifier === 'string' ? identifier : typeof email === 'string' ? email : '';
      if (!rawId.trim()) {
        res.status(400).json({ error: 'Please enter your registered email address or mobile number' });
        return;
      }

      const cfg = getVerificationServiceConfig();
      if (!cfg.configured) {
        res.status(503).json({
          error:
            'Password reset verification is unavailable because no real email or SMS delivery provider is configured.',
          verificationConfigured: false,
          missingConfig: cfg.missingConfig,
        });
        return;
      }

      const user = await findUserByIdentifier(rawId);
      if (!user) {
        res.json({
          verificationConfigured: true,
          message: 'If an account matches those details, a verification code has been dispatched.',
        });
        return;
      }

      const code = String(crypto.randomInt(100000, 999999));
      const hash = crypto.createHash('sha256').update(code).digest('hex');
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
      await db.updateById('users', user._id, {
        resetTokenHash: hash,
        resetTokenExpiresAt: expiresAt,
        resetAttempts: 0,
      });

      const channel = await dispatchRealResetOtp(user, code);
      res.json({
        verificationConfigured: true,
        channel,
        message:
          channel === 'email'
            ? 'Verification code sent to your registered email address (valid for 15 minutes).'
            : 'Verification code sent via SMS to your registered mobile number (valid for 15 minutes).',
      });
    } catch (err: any) {
      console.error('Forgot password error:', err);
      res.status(502).json({
        error: err?.message || 'Unable to send verification code right now.',
      });
    }
  });

  app.post('/api/auth/reset-password', async (req, res) => {
    const { identifier, email, code, newPassword, confirmPassword } = req.body || {};
    const rawId = typeof identifier === 'string' ? identifier : typeof email === 'string' ? email : '';
    if (
      !rawId.trim() ||
      typeof code !== 'string' ||
      typeof newPassword !== 'string' ||
      newPassword.length < 6
    ) {
      res.status(400).json({
        error: 'Registered email/mobile, 6-digit verification code, and new password (6+ chars) are required',
      });
      return;
    }

    if (typeof confirmPassword === 'string' && newPassword !== confirmPassword) {
      res.status(400).json({ error: 'New password and confirm password do not match' });
      return;
    }

    const user = await findUserByIdentifier(rawId);
    if (!user || !user.resetTokenHash || !user.resetTokenExpiresAt) {
      res.status(400).json({ error: 'Invalid or expired password reset request' });
      return;
    }
    if ((Number(user.resetAttempts) || 0) >= 5) {
      await db.updateById('users', user._id, {
        resetTokenHash: null,
        resetTokenExpiresAt: null,
        resetAttempts: 0,
      });
      res.status(429).json({ error: 'Too many failed verification attempts. Request a new code.' });
      return;
    }
    if (new Date(user.resetTokenExpiresAt).getTime() < Date.now()) {
      res.status(400).json({ error: 'Verification code has expired' });
      return;
    }

    const codeHash = crypto.createHash('sha256').update(code.trim()).digest('hex');
    if (codeHash !== user.resetTokenHash) {
      await db.updateById('users', user._id, { resetAttempts: (Number(user.resetAttempts) || 0) + 1 });
      res.status(400).json({ error: 'Incorrect verification code' });
      return;
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await db.updateById('users', user._id, {
      passwordHash,
      resetTokenHash: null,
      resetTokenExpiresAt: null,
      resetAttempts: 0,
    });

    res.json({ message: 'Password updated successfully. You can now sign in.' });
  });

  app.post('/api/auth/change-password', requireAuth, async (req: AuthedRequest, res: Response) => {
    const { currentPassword, newPassword, confirmPassword } = req.body || {};
    if (
      typeof currentPassword !== 'string' ||
      typeof newPassword !== 'string' ||
      !currentPassword ||
      newPassword.length < 6
    ) {
      res.status(400).json({ error: 'Current password and a new password (6+ characters) are required' });
      return;
    }
    if (typeof confirmPassword === 'string' && newPassword !== confirmPassword) {
      res.status(400).json({ error: 'New password and confirm password do not match' });
      return;
    }

    const user = await db.findById('users', req.user!.userId);
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    const matchesCurrent = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!matchesCurrent) {
      res.status(401).json({ error: 'Current password is incorrect' });
      return;
    }
    if (currentPassword === newPassword) {
      res.status(400).json({ error: 'New password must be different from your current password' });
      return;
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await db.updateById('users', user._id, { passwordHash });
    res.json({ message: 'Password changed successfully.' });
  });

  app.get('/api/auth/me', requireAuth, async (req: AuthedRequest, res: Response) => {
    const user = await db.findById('users', req.user!.userId);
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    const driverRaw = user.role === 'driver' ? await db.findOne('drivers', { userId: user._id }) : null;
    const driver = sanitizeDriverRecord(driverRaw);
    const vehicles = user.role === 'driver' ? await db.find('vehicles', { userId: user._id }) : [];
    const refreshedToken = signToken({ userId: user._id, role: user.role, email: user.email }, '7d');
    res.json({ token: refreshedToken, user: sanitizeUser(user), driver, vehicles });
  });

  app.put('/api/auth/profile', requireAuth, async (req: AuthedRequest, res: Response) => {
    const userId = req.user!.userId;
    const {
      name,
      email,
      phone,
      avatarUrl,
      preferredLanguage,
      preferredTheme,
      emergencyContact,
      driverBio,
      licenseNumber,
      vehicle,
    } = req.body || {};

    const updates: Record<string, any> = {};
    if (typeof name === 'string') {
      if (name.trim().length < 2) {
        res.status(400).json({ error: 'Full name must be at least 2 characters' });
        return;
      }
      updates.name = name.trim();
    }
    if (typeof email === 'string') {
      const cleanEmail = email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        res.status(400).json({ error: 'Please enter a valid email address' });
        return;
      }
      const existing = await db.findOne('users', { email: cleanEmail });
      if (existing && existing._id !== userId) {
        res.status(409).json({ error: 'Another account already uses this email address' });
        return;
      }
      updates.email = cleanEmail;
    }
    if (typeof phone === 'string') {
      if (!isValidMobileNumber(phone.trim())) {
        res.status(400).json({ error: 'Please enter a valid 10 to 15 digit mobile number' });
        return;
      }
      const norm = normalizePhoneDigits(phone.trim());
      const users = await db.find('users');
      const dupPhone = users.find((u) => u._id !== userId && normalizePhoneDigits(String(u.phone || '')) === norm);
      if (dupPhone) {
        res.status(409).json({ error: 'Another account already uses this mobile number' });
        return;
      }
      updates.phone = phone.trim();
      updates.phoneNormalized = norm;
    }
    if (typeof avatarUrl === 'string') {
      if (!isValidUrlOrLocalAsset(avatarUrl.trim())) {
        res.status(400).json({ error: 'Invalid avatar URL' });
        return;
      }
      updates.avatarUrl = avatarUrl.trim();
    }
    if (['en', 'kn', 'hi', 'ta', 'te'].includes(preferredLanguage)) {
      updates.preferredLanguage = preferredLanguage;
    }
    if (['light', 'dark'].includes(preferredTheme)) {
      updates.preferredTheme = preferredTheme;
    }
    if (emergencyContact && typeof emergencyContact === 'object') {
      updates.emergencyContact = {
        name: String(emergencyContact.name || '').trim().slice(0, 80),
        phone: String(emergencyContact.phone || '').trim().slice(0, 30),
        relation: String(emergencyContact.relation || '').trim().slice(0, 40),
      };
    }

    const updatedUser = await db.updateById('users', userId, updates);

    let driver = await db.findOne('drivers', { userId });
    if (updatedUser?.role === 'driver' && driver) {
      const driverUpdates: Record<string, any> = {};
      if (typeof driverBio === 'string') driverUpdates.bio = driverBio.trim().slice(0, 300);
      if (typeof licenseNumber === 'string' && licenseNumber.trim()) {
        driverUpdates.licenseNumber = licenseNumber.trim().toUpperCase();
      }
      if (Object.keys(driverUpdates).length > 0) {
        driver = await db.updateById('drivers', driver._id, driverUpdates);
      }

      if (vehicle && typeof vehicle === 'object' && typeof vehicle.make === 'string' && vehicle.make.trim()) {
        if (vehicle._id) {
          await db.updateById('vehicles', String(vehicle._id), {
            make: vehicle.make.trim(),
            model: String(vehicle.model || '').trim(),
            color: String(vehicle.color || '').trim(),
            plateNumber: String(vehicle.plateNumber || '').trim().toUpperCase(),
            seatsCapacity: Math.min(7, Math.max(1, Number(vehicle.seatsCapacity) || 4)),
            fuelType: ['petrol', 'diesel', 'ev', 'hybrid'].includes(vehicle.fuelType) ? vehicle.fuelType : 'petrol',
          });
        } else if (driver) {
          await db.create('vehicles', {
            driverId: driver._id,
            userId,
            make: vehicle.make.trim(),
            model: String(vehicle.model || 'Sedan').trim(),
            color: String(vehicle.color || 'White').trim(),
            plateNumber: String(vehicle.plateNumber || `KA01CS${Math.floor(1000 + Math.random() * 9000)}`)
              .trim()
              .toUpperCase(),
            seatsCapacity: Math.min(7, Math.max(1, Number(vehicle.seatsCapacity) || 4)),
            fuelType: ['petrol', 'diesel', 'ev', 'hybrid'].includes(vehicle.fuelType) ? vehicle.fuelType : 'petrol',
          });
        }
      }
    }

    const vehicles = updatedUser?.role === 'driver' ? await db.find('vehicles', { userId }) : [];
    res.json({ user: sanitizeUser(updatedUser), driver: sanitizeDriverRecord(driver), vehicles });
  });

  // ==========================================
  // PHASE 3: DRIVER REGISTRATION, AUTH, AVAILABILITY, DOCUMENTS & DASHBOARD
  // ==========================================
  app.post('/api/driver/register', async (req, res) => {
    const savedKeys: string[] = [];
    try {
      const {
        name,
        phone,
        email,
        password,
        confirmPassword,
        dateOfBirth,
        address,
        acceptTerms,
        vehicleType,
        plateNumber,
        make,
        model,
        color,
        seatsCapacity,
        fuelType,
        licenseNumber,
        rcNumber,
        rcDetails,
        insuranceNumber,
        insuranceDetails,
        insuranceExpiry,
        bio,
        profilePhoto,
        documents,
      } = req.body || {};

      if (
        typeof name !== 'string' ||
        typeof phone !== 'string' ||
        typeof email !== 'string' ||
        typeof password !== 'string' ||
        typeof dateOfBirth !== 'string' ||
        typeof address !== 'string'
      ) {
        res.status(400).json({
          error: 'Full name, mobile number, email, password, date of birth, and address are required',
        });
        return;
      }

      const cleanName = name.trim();
      const cleanEmail = email.trim().toLowerCase();
      const cleanPhone = phone.trim();
      const normalizedPhone = normalizePhoneDigits(cleanPhone);
      const cleanDob = dateOfBirth.trim();
      const cleanAddress = address.trim();

      if (cleanName.length < 2) {
        res.status(400).json({ error: 'Full name must be at least 2 characters' });
        return;
      }
      if (!isValidMobileNumber(cleanPhone)) {
        res.status(400).json({ error: 'Please enter a valid 10 to 15 digit mobile number' });
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        res.status(400).json({ error: 'Please enter a valid email address' });
        return;
      }
      if (password.length < 6) {
        res.status(400).json({ error: 'Password must be at least 6 characters' });
        return;
      }
      if (typeof confirmPassword === 'string' && password !== confirmPassword) {
        res.status(400).json({ error: 'Password and confirm password do not match' });
        return;
      }
      if (!isAdultDateOfBirth(cleanDob)) {
        res.status(400).json({ error: 'Driver must be at least 18 years old with a valid date of birth' });
        return;
      }
      if (cleanAddress.length < 5) {
        res.status(400).json({ error: 'Please enter your complete residential address' });
        return;
      }
      if (acceptTerms === false) {
        res.status(400).json({ error: 'You must agree to the Driver Terms and Conditions' });
        return;
      }

      const cleanVehicleType = ['bike', 'auto', 'cab'].includes(String(vehicleType || '').toLowerCase())
        ? (String(vehicleType).toLowerCase() as 'bike' | 'auto' | 'cab')
        : null;
      if (!cleanVehicleType) {
        res.status(400).json({ error: 'Vehicle type must be Bike, Auto, or Cab' });
        return;
      }

      const cleanPlate = typeof plateNumber === 'string' ? plateNumber.trim().toUpperCase().replace(/\s+/g, '') : '';
      const cleanModel = typeof model === 'string' ? model.trim() : '';
      const cleanColor = typeof color === 'string' ? color.trim() : '';
      const cleanLicense = typeof licenseNumber === 'string' ? licenseNumber.trim().toUpperCase() : '';
      const cleanRcNumber = typeof rcNumber === 'string' ? rcNumber.trim().toUpperCase() : '';
      const cleanInsuranceNumber = typeof insuranceNumber === 'string' ? insuranceNumber.trim().toUpperCase() : '';

      if (!cleanPlate || cleanPlate.length < 5) {
        res.status(400).json({ error: 'Valid vehicle registration number is required' });
        return;
      }
      if (!cleanModel || !cleanColor) {
        res.status(400).json({ error: 'Vehicle model and colour are required' });
        return;
      }
      if (!cleanLicense || cleanLicense.length < 5) {
        res.status(400).json({ error: 'Valid driving licence number is required' });
        return;
      }
      if (!cleanRcNumber) {
        res.status(400).json({ error: 'Vehicle registration certificate (RC) number/details are required' });
        return;
      }
      if (!cleanInsuranceNumber) {
        res.status(400).json({ error: 'Vehicle insurance policy number/details are required' });
        return;
      }

      // Duplicate account & plate checks
      const existingEmail = await db.findOne('users', { email: cleanEmail });
      if (existingEmail) {
        res.status(409).json({ error: 'An account with this email address already exists' });
        return;
      }
      const allUsers = await db.find('users');
      const existingPhone = allUsers.find((u) => normalizePhoneDigits(String(u.phone || '')) === normalizedPhone);
      if (existingPhone) {
        res.status(409).json({ error: 'An account with this mobile number already exists' });
        return;
      }
      const existingPlate = await db.findOne('vehicles', { plateNumber: cleanPlate });
      if (existingPlate) {
        res.status(409).json({ error: 'This vehicle registration number is already registered' });
        return;
      }

      // Validate and write uploaded files privately BEFORE database mutations
      const stagedDocs: { docType: DriverDocType; file: ReturnType<typeof savePrivateDriverDocument> }[] = [];
      const docInputs: [DriverDocType, IncomingDocPayload | undefined][] = [
        ['profile_photo', profilePhoto || documents?.profilePhoto],
        ['license', documents?.license],
        ['rc', documents?.rc],
        ['insurance', documents?.insurance],
      ];

      for (const [docType, payload] of docInputs) {
        if (payload && typeof payload.dataBase64 === 'string' && payload.dataBase64.trim()) {
          const saved = savePrivateDriverDocument(docType, payload);
          savedKeys.push(saved.storageKey);
          stagedDocs.push({ docType, file: saved });
        }
      }

      const passwordHash = await bcrypt.hash(password, 10);
      let uniqueRef = generateReferralCode(cleanName);
      while (await db.findOne('users', { referralCode: uniqueRef })) {
        uniqueRef = generateReferralCode(cleanName);
      }

      const user = await db.create('users', {
        name: cleanName,
        email: cleanEmail,
        passwordHash,
        phone: cleanPhone,
        phoneNormalized: normalizedPhone,
        role: 'driver',
        avatarUrl: '',
        dateOfBirth: cleanDob,
        address: cleanAddress,
        preferredLanguage: 'en',
        preferredTheme: 'light',
        referralCode: uniqueRef,
        referredBy: null,
        walletCredits: 0,
        rewardPoints: 50,
        rewardTier: 'Bronze',
        emergencyContact: { name: '', phone: '', relation: '' },
        welcomeCouponClaimed: false,
        isSuspended: false,
      });

      const driverProfile = await db.create('drivers', {
        userId: user._id,
        licenseNumber: cleanLicense,
        dateOfBirth: cleanDob,
        address: cleanAddress,
        verifiedStatus: 'pending',
        verificationNotes: 'Documents submitted and awaiting admin verification.',
        isOnline: false,
        availabilityUpdatedAt: null,
        totalTrips: 0,
        totalEarnings: 0,
        ratingAverage: 0,
        ratingCount: 0,
        bio: typeof bio === 'string' && bio.trim() ? bio.trim().slice(0, 300) : 'CommuteShare Driver Partner',
        liveLocationSharing: false,
        lastLocation: { lat: null, lng: null, updatedAt: null },
      });

      const defaultSeats = cleanVehicleType === 'bike' ? 1 : cleanVehicleType === 'auto' ? 3 : 4;
      const vehicleRecord = await db.create('vehicles', {
        driverId: driverProfile._id,
        userId: user._id,
        vehicleType: cleanVehicleType,
        make: typeof make === 'string' && make.trim() ? make.trim() : cleanModel.split(' ')[0] || 'Standard',
        model: cleanModel,
        color: cleanColor,
        plateNumber: cleanPlate,
        seatsCapacity: Math.min(7, Math.max(1, Number(seatsCapacity) || defaultSeats)),
        fuelType: ['petrol', 'diesel', 'ev', 'hybrid', 'cng'].includes(fuelType) ? fuelType : 'petrol',
        rcNumber: cleanRcNumber,
        rcDetails: typeof rcDetails === 'string' ? rcDetails.trim().slice(0, 200) : '',
        insuranceNumber: cleanInsuranceNumber,
        insuranceDetails: typeof insuranceDetails === 'string' ? insuranceDetails.trim().slice(0, 200) : '',
        insuranceExpiry: typeof insuranceExpiry === 'string' ? insuranceExpiry.trim().slice(0, 20) : '',
      });

      const createdDocs: any[] = [];
      let updatedUser = user;
      for (const item of stagedDocs) {
        const docRecord = await db.create('driverdocuments', {
          driverId: driverProfile._id,
          userId: user._id,
          docType: item.docType,
          originalName: item.file.originalName,
          mimeType: item.file.mimeType,
          sizeBytes: item.file.sizeBytes,
          storageKey: item.file.storageKey,
          status: 'pending',
          reviewNote: '',
        });
        createdDocs.push(sanitizeDriverDoc(docRecord));
        if (item.docType === 'profile_photo') {
          updatedUser = (await db.updateById('users', user._id, {
            avatarUrl: `/api/driver/documents/${docRecord._id}/file`,
          }))!;
        }
      }

      await emitUserNotification(user._id, {
        type: 'registration',
        title: 'Driver Partner Account Created',
        message: 'Your vehicle details and documents are under admin verification (Pending).',
      });

      const token = signToken({ userId: user._id, role: 'driver', email: user.email }, '7d');
      setSessionCookie(res, token, false);

      res.status(201).json({
        token,
        user: sanitizeUser(updatedUser),
        driver: sanitizeDriverRecord(driverProfile),
        vehicles: [vehicleRecord],
        documents: createdDocs,
      });
    } catch (err: any) {
      for (const key of savedKeys) {
        deletePrivateDocIfExists(key);
      }
      console.error('Driver register error:', err);
      res.status(400).json({ error: err?.message || 'Driver registration failed' });
    }
  });

  app.post('/api/driver/login', async (req, res) => {
    try {
      const { identifier, email, password, rememberMe } = req.body || {};
      const rawId = typeof identifier === 'string' ? identifier : typeof email === 'string' ? email : '';
      if (!rawId.trim() || typeof password !== 'string' || !password) {
        res.status(400).json({ error: 'Mobile number or email and password are required' });
        return;
      }

      const user = await findUserByIdentifier(rawId);
      if (!user) {
        res.status(401).json({ error: 'Invalid mobile number/email or password' });
        return;
      }
      if (user.isSuspended) {
        res.status(403).json({ error: 'This driver account has been suspended by an administrator' });
        return;
      }

      const ok = await bcrypt.compare(password, user.passwordHash);
      if (!ok) {
        res.status(401).json({ error: 'Invalid mobile number/email or password' });
        return;
      }

      if (user.role !== 'driver') {
        res.status(403).json({
          error: 'This account is not registered as a Driver. Please use Customer Login or register as a Driver.',
          requiredPortal: 'customer',
        });
        return;
      }

      const driverRaw = await db.findOne('drivers', { userId: user._id });
      const vehicles = await db.find('vehicles', { userId: user._id });
      const documents = (await db.find('driverdocuments', { userId: user._id })).map(sanitizeDriverDoc);

      const token = signToken(
        { userId: user._id, role: user.role, email: user.email },
        rememberMe ? '30d' : '24h'
      );
      setSessionCookie(res, token, Boolean(rememberMe));

      res.json({
        token,
        user: sanitizeUser(user),
        driver: sanitizeDriverRecord(driverRaw),
        vehicles,
        documents,
      });
    } catch (err) {
      console.error('Driver login error:', err);
      res.status(500).json({ error: 'Driver login failed' });
    }
  });

  app.get('/api/driver/dashboard', requireAuth, requireRole('driver', 'admin'), async (req: AuthedRequest, res: Response) => {
    const userId = req.user!.userId;
    const [user, driverRaw, vehicles, docsRaw, rides, bookings, users] = await Promise.all([
      db.findById('users', userId),
      db.findOne('drivers', { userId }),
      db.find('vehicles', { userId }),
      db.find('driverdocuments', { userId }, { createdAt: -1 }),
      db.find('rides', { driverId: userId }, { createdAt: -1 }),
      db.find('bookings', { driverId: userId }, { createdAt: -1 }),
      db.find('users'),
    ]);

    if (!user || !driverRaw) {
      res.status(404).json({ error: 'Driver profile not found' });
      return;
    }

    const driver = sanitizeDriverRecord(driverRaw);
    const todayIso = new Date().toISOString().slice(0, 10);
    const rideMap = new Map(rides.map((r) => [r._id, r]));
    const userMap = new Map(users.map((u) => [u._id, sanitizeUser(u)]));
    const vehicleMap = new Map(vehicles.map((v) => [v._id, v]));

    const completedRides = rides.filter((r) => r.status === 'completed');
    const completedBookings = bookings.filter((b) => b.status === 'completed');

    const todayEarnings = completedBookings
      .filter((b) => {
        const bDate = String(b.updatedAt || b.createdAt || '').slice(0, 10);
        const rideDate = rideMap.get(b.rideId)?.departureDate;
        return bDate === todayIso || rideDate === todayIso;
      })
      .reduce((sum, b) => sum + (Number(b.originalAmount) || 0), 0);

    const totalDistanceKm = Math.round(
      completedRides.reduce((sum, r) => sum + (Number(r.distanceKm) || 0), 0) * 10
    ) / 10;

    const completedRidesCount = Math.max(Number(driver.totalTrips) || 0, completedRides.length);
    const eligibleForRideRequests = Boolean(driver.isOnline) && isDriverApproved(driver.verifiedStatus);

    res.json({
      user: sanitizeUser(user),
      driver,
      vehicles,
      documents: docsRaw.map(sanitizeDriverDoc),
      eligibleForRideRequests,
      metrics: {
        todayEarnings,
        totalEarnings: Number(driver.totalEarnings) || 0,
        completedRidesCount,
        totalDistanceKm,
        ratingAverage: Number(driver.ratingAverage) || 0,
        ratingCount: Number(driver.ratingCount) || 0,
      },
      recentRides: rides.slice(0, 10).map((r) => ({
        ...r,
        vehicle: vehicleMap.get(r.vehicleId) || null,
      })),
      bookings: bookings.map((b) => ({
        ...b,
        ride: rideMap.get(b.rideId) || null,
        passenger: userMap.get(b.passengerId) || null,
      })),
    });
  });

  app.patch('/api/driver/availability', requireAuth, requireRole('driver', 'admin'), async (req: AuthedRequest, res: Response) => {
    const { isOnline } = req.body || {};
    if (typeof isOnline !== 'boolean') {
      res.status(400).json({ error: 'isOnline boolean value is required' });
      return;
    }

    const driver = await db.findOne('drivers', { userId: req.user!.userId });
    if (!driver) {
      res.status(404).json({ error: 'Driver profile not found' });
      return;
    }

    const nowIso = new Date().toISOString();
    const updated = await db.updateById('drivers', driver._id, {
      isOnline,
      availabilityUpdatedAt: nowIso,
    });

    const sanitized = sanitizeDriverRecord(updated);
    res.json({
      driver: sanitized,
      isOnline: sanitized.isOnline,
      availabilityUpdatedAt: sanitized.availabilityUpdatedAt,
      eligibleForRideRequests: sanitized.isOnline && isDriverApproved(sanitized.verifiedStatus),
    });
  });

  app.put('/api/driver/profile', requireAuth, requireRole('driver', 'admin'), async (req: AuthedRequest, res: Response) => {
    try {
      const userId = req.user!.userId;
      const {
        name,
        email,
        phone,
        dateOfBirth,
        address,
        bio,
        licenseNumber,
        vehicle,
      } = req.body || {};

      const userUpdates: Record<string, any> = {};
      if (typeof name === 'string') {
        if (name.trim().length < 2) {
          res.status(400).json({ error: 'Full name must be at least 2 characters' });
          return;
        }
        userUpdates.name = name.trim();
      }
      if (typeof email === 'string') {
        const cleanEmail = email.trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
          res.status(400).json({ error: 'Please enter a valid email address' });
          return;
        }
        const dup = await db.findOne('users', { email: cleanEmail });
        if (dup && dup._id !== userId) {
          res.status(409).json({ error: 'Another account already uses this email address' });
          return;
        }
        userUpdates.email = cleanEmail;
      }
      if (typeof phone === 'string') {
        if (!isValidMobileNumber(phone.trim())) {
          res.status(400).json({ error: 'Please enter a valid 10 to 15 digit mobile number' });
          return;
        }
        const norm = normalizePhoneDigits(phone.trim());
        const users = await db.find('users');
        const dupPhone = users.find((u) => u._id !== userId && normalizePhoneDigits(String(u.phone || '')) === norm);
        if (dupPhone) {
          res.status(409).json({ error: 'Another account already uses this mobile number' });
          return;
        }
        userUpdates.phone = phone.trim();
        userUpdates.phoneNormalized = norm;
      }
      if (typeof dateOfBirth === 'string' && dateOfBirth.trim()) {
        if (!isAdultDateOfBirth(dateOfBirth.trim())) {
          res.status(400).json({ error: 'Driver must be at least 18 years old with a valid date of birth' });
          return;
        }
        userUpdates.dateOfBirth = dateOfBirth.trim();
      }
      if (typeof address === 'string') {
        if (address.trim().length < 5) {
          res.status(400).json({ error: 'Residential address must be at least 5 characters' });
          return;
        }
        userUpdates.address = address.trim();
      }

      const updatedUser = Object.keys(userUpdates).length
        ? await db.updateById('users', userId, userUpdates)
        : await db.findById('users', userId);

      let driver = await db.findOne('drivers', { userId });
      if (driver) {
        const driverUpdates: Record<string, any> = {};
        if (userUpdates.dateOfBirth) driverUpdates.dateOfBirth = userUpdates.dateOfBirth;
        if (userUpdates.address) driverUpdates.address = userUpdates.address;
        if (typeof bio === 'string') driverUpdates.bio = bio.trim().slice(0, 300);
        if (typeof licenseNumber === 'string' && licenseNumber.trim()) {
          driverUpdates.licenseNumber = licenseNumber.trim().toUpperCase();
        }
        if (Object.keys(driverUpdates).length > 0) {
          driver = await db.updateById('drivers', driver._id, driverUpdates);
        }
      }

      if (vehicle && typeof vehicle === 'object' && driver) {
        const cleanPlate = typeof vehicle.plateNumber === 'string'
          ? vehicle.plateNumber.trim().toUpperCase().replace(/\s+/g, '')
          : '';
        if (cleanPlate) {
          const dupPlate = await db.findOne('vehicles', { plateNumber: cleanPlate });
          if (dupPlate && dupPlate.userId !== userId && dupPlate._id !== vehicle._id) {
            res.status(409).json({ error: 'Another driver already registered this vehicle number' });
            return;
          }
        }
        const vType = ['bike', 'auto', 'cab'].includes(String(vehicle.vehicleType || '').toLowerCase())
          ? String(vehicle.vehicleType).toLowerCase()
          : 'cab';

        const existingVehicles = await db.find('vehicles', { userId });
        const targetVehicleId = vehicle._id || existingVehicles[0]?._id;
        const vehicleData = {
          vehicleType: vType,
          make: String(vehicle.make || vehicle.model?.split(' ')[0] || 'Standard').trim(),
          model: String(vehicle.model || '').trim(),
          color: String(vehicle.color || '').trim(),
          plateNumber: cleanPlate || existingVehicles[0]?.plateNumber || '',
          seatsCapacity: Math.min(7, Math.max(1, Number(vehicle.seatsCapacity) || (vType === 'bike' ? 1 : vType === 'auto' ? 3 : 4))),
          fuelType: ['petrol', 'diesel', 'ev', 'hybrid', 'cng'].includes(vehicle.fuelType) ? vehicle.fuelType : 'petrol',
          rcNumber: String(vehicle.rcNumber || '').trim().toUpperCase(),
          rcDetails: String(vehicle.rcDetails || '').trim().slice(0, 200),
          insuranceNumber: String(vehicle.insuranceNumber || '').trim().toUpperCase(),
          insuranceDetails: String(vehicle.insuranceDetails || '').trim().slice(0, 200),
          insuranceExpiry: String(vehicle.insuranceExpiry || '').trim().slice(0, 20),
        };

        if (targetVehicleId) {
          await db.updateById('vehicles', targetVehicleId, vehicleData);
        } else {
          await db.create('vehicles', {
            driverId: driver._id,
            userId,
            ...vehicleData,
          });
        }
      }

      const vehicles = await db.find('vehicles', { userId });
      res.json({
        user: sanitizeUser(updatedUser),
        driver: sanitizeDriverRecord(driver),
        vehicles,
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to update driver profile' });
    }
  });

  app.get('/api/driver/documents', requireAuth, requireRole('driver', 'admin'), async (req: AuthedRequest, res: Response) => {
    const docs = await db.find('driverdocuments', { userId: req.user!.userId }, { createdAt: -1 });
    res.json({ documents: docs.map(sanitizeDriverDoc) });
  });

  app.post('/api/driver/documents', requireAuth, requireRole('driver', 'admin'), async (req: AuthedRequest, res: Response) => {
    try {
      const userId = req.user!.userId;
      const { docType, fileName, mimeType, dataBase64 } = req.body || {};
      const validTypes: DriverDocType[] = ['profile_photo', 'license', 'rc', 'insurance'];
      if (!validTypes.includes(docType)) {
        res.status(400).json({ error: 'Invalid document type. Must be profile_photo, license, rc, or insurance.' });
        return;
      }

      const driver = await db.findOne('drivers', { userId });
      if (!driver) {
        res.status(404).json({ error: 'Driver profile not found' });
        return;
      }

      const saved = savePrivateDriverDocument(docType, { fileName, mimeType, dataBase64 });

      // Remove existing document of the same type so each slot keeps the latest verified file
      const existing = await db.find('driverdocuments', { userId, docType });
      for (const old of existing) {
        deletePrivateDocIfExists(old.storageKey);
        await db.deleteById('driverdocuments', old._id);
      }

      const docRecord = await db.create('driverdocuments', {
        driverId: driver._id,
        userId,
        docType,
        originalName: saved.originalName,
        mimeType: saved.mimeType,
        sizeBytes: saved.sizeBytes,
        storageKey: saved.storageKey,
        status: 'pending',
        reviewNote: '',
      });

      let updatedUser = await db.findById('users', userId);
      if (docType === 'profile_photo') {
        updatedUser = await db.updateById('users', userId, {
          avatarUrl: `/api/driver/documents/${docRecord._id}/file`,
        });
      }

      let updatedDriver = driver;
      if (docType !== 'profile_photo' && driver.verifiedStatus === 'rejected') {
        updatedDriver = (await db.updateById('drivers', driver._id, {
          verifiedStatus: 'pending',
          verificationNotes: 'Updated document submitted for re-verification.',
        }))!;
      }

      const allDocs = await db.find('driverdocuments', { userId }, { createdAt: -1 });
      res.status(201).json({
        document: sanitizeDriverDoc(docRecord),
        documents: allDocs.map(sanitizeDriverDoc),
        user: sanitizeUser(updatedUser),
        driver: sanitizeDriverRecord(updatedDriver),
      });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Document upload failed' });
    }
  });

  app.get('/api/driver/documents/:id/file', requireAuth, async (req: AuthedRequest, res: Response) => {
    const doc = await db.findById('driverdocuments', req.params.id);
    if (!doc) {
      res.status(404).json({ error: 'Document not found' });
      return;
    }
    if (doc.userId !== req.user!.userId && req.user!.role !== 'admin') {
      res.status(403).json({ error: 'Access denied to private driver document' });
      return;
    }
    try {
      const filePath = resolvePrivateDocPath(doc.storageKey);
      if (!fs.existsSync(filePath)) {
        res.status(404).json({ error: 'Stored document file is missing' });
        return;
      }
      res.setHeader('Content-Type', doc.mimeType || 'application/octet-stream');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('Content-Disposition', `inline; filename="${doc.originalName || 'document'}"`);
      res.sendFile(filePath);
    } catch {
      res.status(400).json({ error: 'Invalid document reference' });
    }
  });

  // ==========================================
  // RIDES & SMART MATCHING
  // ==========================================
  app.get('/api/rides', async (req, res) => {
    try {
      const {
        pickup,
        destination,
        pickupLat,
        pickupLng,
        destLat,
        destLng,
        date,
        time,
        passengers,
        maxPrice,
        verifiedOnly,
        fuelType,
        vehicleType,
        sortBy,
        includeAll,
      } = req.query;

      const allRides = await db.find('rides', {}, { departureDate: 1, departureTime: 1 });
      const activeRides = includeAll === 'true'
        ? allRides
        : allRides.filter((r) => r.status === 'scheduled' || r.status === 'active');

      const users = await db.find('users');
      const drivers = await db.find('drivers');
      const vehicles = await db.find('vehicles');

      const userMap = new Map(users.map((u) => [u._id, u]));
      const driverMap = new Map(drivers.map((d) => [d.userId, d]));
      const vehicleMap = new Map(vehicles.map((v) => [v._id, v]));

      const minSeats = passengers ? Math.max(1, Number(passengers)) : 1;
      const maxPriceNum = maxPrice ? Number(maxPrice) : Infinity;

      const matchQuery = {
        pickupText: typeof pickup === 'string' ? pickup : undefined,
        destinationText: typeof destination === 'string' ? destination : undefined,
        pickupLat: pickupLat !== undefined && pickupLat !== '' ? Number(pickupLat) : undefined,
        pickupLng: pickupLng !== undefined && pickupLng !== '' ? Number(pickupLng) : undefined,
        destLat: destLat !== undefined && destLat !== '' ? Number(destLat) : undefined,
        destLng: destLng !== undefined && destLng !== '' ? Number(destLng) : undefined,
        date: typeof date === 'string' && date ? date : undefined,
        time: typeof time === 'string' && time ? time : undefined,
        passengers: minSeats,
      };

      const enriched: any[] = activeRides
        .map((ride: any) => {
          const driverUser = userMap.get(ride.driverId);
          const driverMeta: any = driverMap.get(ride.driverId) || {
            verifiedStatus: 'pending',
            isOnline: false,
            ratingAverage: 0,
            ratingCount: 0,
            totalTrips: 0,
            bio: '',
          };
          const vehicle = vehicleMap.get(ride.vehicleId) || null;
          const match = computeRideMatch(ride, driverMeta, matchQuery);

          return {
            ...ride,
            driver: driverUser
              ? {
                  _id: driverUser._id,
                  name: driverUser.name,
                  avatarUrl: driverUser.avatarUrl,
                  verifiedStatus: normalizeVerificationStatus(driverMeta.verifiedStatus),
                  isOnline: Boolean(driverMeta.isOnline),
                  ratingAverage: driverMeta.ratingAverage,
                  ratingCount: driverMeta.ratingCount,
                  totalTrips: driverMeta.totalTrips,
                  bio: driverMeta.bio || '',
                }
              : null,
            vehicle,
            match,
          };
        })
        .filter((item) => {
          // Offline or unapproved drivers cannot receive ride requests on live searches
          if (includeAll !== 'true') {
            if (!item.driver?.isOnline) return false;
            if (!isDriverApproved(item.driver?.verifiedStatus)) return false;
          }
          if (item.availableSeats < minSeats) return false;
          if (item.pricePerSeat > maxPriceNum) return false;
          if (verifiedOnly === 'true' && !isDriverApproved(item.driver?.verifiedStatus)) return false;
          if (typeof fuelType === 'string' && fuelType && fuelType !== 'all' && item.vehicle?.fuelType !== fuelType) {
            return false;
          }
          if (
            typeof vehicleType === 'string' &&
            vehicleType &&
            vehicleType !== 'all' &&
            (item.vehicle?.vehicleType || 'cab') !== vehicleType
          ) {
            return false;
          }
          return true;
        });

      const sortMode = typeof sortBy === 'string' ? sortBy : 'best_match';
      enriched.sort((a, b) => {
        if (sortMode === 'lowest_price') return a.pricePerSeat - b.pricePerSeat;
        if (sortMode === 'earliest_departure') {
          return `${a.departureDate} ${a.departureTime}`.localeCompare(`${b.departureDate} ${b.departureTime}`);
        }
        if (sortMode === 'highest_rated') return (b.driver?.ratingAverage || 0) - (a.driver?.ratingAverage || 0);
        return b.match.totalScore - a.match.totalScore;
      });

      res.json({ rides: enriched });
    } catch (err) {
      console.error('Search rides error:', err);
      res.status(500).json({ error: 'Failed to search rides' });
    }
  });

  app.get('/api/rides/my', requireAuth, requireRole('driver', 'admin'), async (req: AuthedRequest, res: Response) => {
    const rides = await db.find('rides', { driverId: req.user!.userId }, { createdAt: -1 });
    const vehicles = await db.find('vehicles', { userId: req.user!.userId });
    const bookings = await db.find('bookings', { driverId: req.user!.userId });
    const users = await db.find('users');
    const userMap = new Map(users.map((u) => [u._id, sanitizeUser(u)]));
    const vehicleMap = new Map(vehicles.map((v) => [v._id, v]));

    const enriched = rides.map((ride) => ({
      ...ride,
      vehicle: vehicleMap.get(ride.vehicleId) || null,
      bookings: bookings
        .filter((b) => b.rideId === ride._id)
        .map((b) => ({ ...b, passenger: userMap.get(b.passengerId) || null })),
    }));

    res.json({ rides: enriched });
  });

  app.post('/api/rides', requireAuth, requireRole('driver', 'admin'), async (req: AuthedRequest, res: Response) => {
    try {
      if (req.user!.role === 'driver') {
        const driverProfile = await db.findOne('drivers', { userId: req.user!.userId });
        if (!driverProfile || !isDriverApproved(driverProfile.verifiedStatus)) {
          res.status(403).json({
            error: 'Your driver documents must be approved by an administrator before publishing rides.',
          });
          return;
        }
      }

      const { origin, destination, departureDate, departureTime, totalSeats, pricePerSeat, vehicleId, notes } =
        req.body || {};

      if (
        !origin?.name ||
        typeof origin.lat !== 'number' ||
        typeof origin.lng !== 'number' ||
        !destination?.name ||
        typeof destination.lat !== 'number' ||
        typeof destination.lng !== 'number' ||
        typeof departureDate !== 'string' ||
        typeof departureTime !== 'string'
      ) {
        res.status(400).json({ error: 'Origin, destination coordinates, departure date, and time are required' });
        return;
      }

      const seats = Math.min(7, Math.max(1, Number(totalSeats) || 3));
      const price = Math.max(10, Number(pricePerSeat) || 100);

      let chosenVehicleId = typeof vehicleId === 'string' ? vehicleId : '';
      if (!chosenVehicleId) {
        const userVehicles = await db.find('vehicles', { userId: req.user!.userId });
        if (userVehicles.length > 0) {
          chosenVehicleId = userVehicles[0]._id;
        } else {
          const driver = await db.findOne('drivers', { userId: req.user!.userId });
          const createdVeh = await db.create('vehicles', {
            driverId: driver?._id || req.user!.userId,
            userId: req.user!.userId,
            make: 'Maruti Suzuki',
            model: 'Dzire',
            color: 'Pearl White',
            plateNumber: `KA01CS${Math.floor(1000 + Math.random() * 9000)}`,
            seatsCapacity: seats + 1,
            fuelType: 'petrol',
          });
          chosenVehicleId = createdVeh._id;
        }
      }

      const distanceKm = haversineDistanceKm(origin.lat, origin.lng, destination.lat, destination.lng);
      const estimatedMinutes = estimateTravelMinutes(distanceKm);
      const co2SavedKg = estimateCo2SavedKg(distanceKm, 1);

      const ride = await db.create('rides', {
        driverId: req.user!.userId,
        vehicleId: chosenVehicleId,
        origin: {
          name: String(origin.name).trim(),
          address: String(origin.address || origin.name).trim(),
          lat: Number(origin.lat),
          lng: Number(origin.lng),
        },
        destination: {
          name: String(destination.name).trim(),
          address: String(destination.address || destination.name).trim(),
          lat: Number(destination.lat),
          lng: Number(destination.lng),
        },
        departureDate,
        departureTime,
        totalSeats: seats,
        availableSeats: seats,
        pricePerSeat: price,
        distanceKm,
        estimatedMinutes,
        co2SavedKg,
        notes: typeof notes === 'string' ? notes.trim().slice(0, 300) : '',
        status: 'scheduled',
        liveLocation: { lat: Number(origin.lat), lng: Number(origin.lng), sharing: false, updatedAt: null },
      });

      emitGlobalEvent('ride:created', { rideId: ride._id });
      res.status(201).json({ ride });
    } catch (err) {
      console.error('Create ride error:', err);
      res.status(500).json({ error: 'Failed to publish ride' });
    }
  });

  app.patch('/api/rides/:id/status', requireAuth, async (req: AuthedRequest, res: Response) => {
    const ride = await db.findById('rides', req.params.id);
    if (!ride) {
      res.status(404).json({ error: 'Ride not found' });
      return;
    }
    if (ride.driverId !== req.user!.userId && req.user!.role !== 'admin') {
      res.status(403).json({ error: 'Only the ride host can update ride status' });
      return;
    }

    const { status } = req.body || {};
    if (!['active', 'completed', 'cancelled'].includes(status)) {
      res.status(400).json({ error: 'Invalid status' });
      return;
    }

    const updatedRide = await db.updateById('rides', ride._id, {
      status,
      ...(status === 'completed' || status === 'cancelled'
        ? { liveLocation: { ...(ride.liveLocation || {}), sharing: false } }
        : {}),
    });

    const rideBookings = await db.find('bookings', { rideId: ride._id });

    if (status === 'cancelled') {
      for (const b of rideBookings) {
        if (b.status === 'pending' || b.status === 'confirmed') {
          await db.updateById('bookings', b._id, { status: 'cancelled' });
          // Refund credits & points if any
          if (b.creditsUsed > 0 || b.pointsRedeemed > 0) {
            const pUser = await db.findById('users', b.passengerId);
            if (pUser) {
              await db.updateById('users', pUser._id, {
                walletCredits: (Number(pUser.walletCredits) || 0) + (Number(b.creditsUsed) || 0),
                rewardPoints: (Number(pUser.rewardPoints) || 0) + (Number(b.pointsRedeemed) || 0),
              });
            }
          }
          await emitUserNotification(b.passengerId, {
            type: 'ride_cancelled',
            title: 'Ride Cancelled by Driver',
            message: `${ride.origin.name} → ${ride.destination.name} on ${ride.departureDate} was cancelled. Credits/points refunded.`,
            metadata: { rideId: ride._id, bookingId: b._id },
          });
        }
      }
    } else if (status === 'completed') {
      let tripRevenue = 0;
      let completedCount = 0;

      for (const b of rideBookings) {
        if (b.status === 'confirmed') {
          completedCount++;
          tripRevenue += Number(b.originalAmount) || 0;
          await db.updateById('bookings', b._id, { status: 'completed' });

          // Award passenger reward points
          const earnedPts = 20 + Math.round((Number(b.finalAmount) || 0) * 0.1);
          await awardRewardPoints(
            b.passengerId,
            earnedPts,
            `Completed ride ${ride.origin.name} → ${ride.destination.name}`,
            b._id
          );

          await emitUserNotification(b.passengerId, {
            type: 'booking_confirmed',
            title: 'Trip Completed — Leave a Review',
            message: `You earned ${earnedPts} reward points! Rate your trip with ${ride.origin.name} → ${ride.destination.name}.`,
            metadata: { rideId: ride._id, bookingId: b._id },
          });

          // Check and credit pending referral reward (₹50 to both referrer and referred user)
          const pendingRef = await db.findOne('referrals', {
            referredUserId: b.passengerId,
            status: 'pending',
          });
          if (pendingRef) {
            await db.updateById('referrals', pendingRef._id, {
              status: 'credited',
              creditedAt: new Date().toISOString(),
            });
            const referrer = await db.findById('users', pendingRef.referrerId);
            const referred = await db.findById('users', pendingRef.referredUserId);
            if (referrer) {
              await db.updateById('users', referrer._id, {
                walletCredits: (Number(referrer.walletCredits) || 0) + 50,
              });
              await emitUserNotification(referrer._id, {
                type: 'referral_reward',
                title: '₹50 Referral Credit Earned!',
                message: `${referred?.name || 'Your friend'} completed their first eligible ride. ₹50 added to your wallet!`,
              });
            }
            if (referred) {
              await db.updateById('users', referred._id, {
                walletCredits: (Number(referred.walletCredits) || 0) + 50,
              });
              await emitUserNotification(referred._id, {
                type: 'referral_reward',
                title: '₹50 Welcome Referral Credit!',
                message: 'You completed your first eligible ride! ₹50 referral bonus added to your wallet.',
              });
            }
          }
        } else if (b.status === 'pending') {
          await db.updateById('bookings', b._id, { status: 'rejected' });
        }
      }

      const driverProfile = await db.findOne('drivers', { userId: ride.driverId });
      if (driverProfile) {
        await db.updateById('drivers', driverProfile._id, {
          totalTrips: (Number(driverProfile.totalTrips) || 0) + 1,
          totalEarnings: (Number(driverProfile.totalEarnings) || 0) + tripRevenue,
        });
      }

      const driverPts = 30 + completedCount * 15;
      await awardRewardPoints(
        ride.driverId,
        driverPts,
        `Hosted trip ${ride.origin.name} → ${ride.destination.name}`,
        ride._id
      );
    }

    emitRideEvent(ride._id, 'ride:updated', { rideId: ride._id, status });
    res.json({ ride: updatedRide });
  });

  // ==========================================
  // SHARED RIDES (PHASE 4B – DRIVER PUBLISH & MANAGE)
  // ==========================================
  const SHARED_HUB_COORDS: Record<string, { name: string; address: string; lat: number; lng: number }> = {
    'koramangala 4th block': { name: 'Koramangala 4th Block', address: 'Sony World Junction, Bengaluru', lat: 12.9352, lng: 77.6245 },
    'electronic city phase 1': { name: 'Electronic City Phase 1', address: 'Infosys Gate 2, Bengaluru', lat: 12.8452, lng: 77.6602 },
    'indiranagar 100ft road': { name: 'Indiranagar 100ft Road', address: 'CMH Road Metro, Bengaluru', lat: 12.9784, lng: 77.6408 },
    'whitefield itpl': { name: 'Whitefield ITPL', address: 'Ascendas Park Square, Bengaluru', lat: 12.9855, lng: 77.7366 },
    'mg road metro': { name: 'MG Road Metro', address: 'Anil Kumble Circle, Bengaluru', lat: 12.9756, lng: 77.6066 },
    'yelahanka campus hub': { name: 'Yelahanka Campus Hub', address: 'University Road, Bengaluru', lat: 13.1007, lng: 77.5963 },
    'jayanagar 4th block': { name: 'Jayanagar 4th Block', address: 'Cool Joint Circle, Bengaluru', lat: 12.925, lng: 77.5838 },
    'manyata tech park': { name: 'Manyata Tech Park', address: 'Nagawara Ring Road, Bengaluru', lat: 13.0458, lng: 77.6203 },
    'hsr layout sector 2': { name: 'HSR Layout Sector 2', address: '27th Main Road, Bengaluru', lat: 12.9121, lng: 77.6446 },
    'hebbal flyover': { name: 'Hebbal Flyover', address: 'Outer Ring Road Junction, Bengaluru', lat: 13.0358, lng: 77.597 },
  };

  function resolveSharedLocationPoint(
    raw: unknown
  ): { ok: true; point: { name: string; address: string; lat: number; lng: number } } | { ok: false; error: string } {
    let rawName = '';
    let rawAddress = '';
    let rawLat: number | null = null;
    let rawLng: number | null = null;

    if (typeof raw === 'string') {
      rawName = raw.trim();
      rawAddress = rawName;
    } else if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      const obj = raw as Record<string, unknown>;
      if (typeof obj.name !== 'string') {
        return { ok: false, error: 'Location name must be a text value' };
      }
      rawName = obj.name.trim();
      rawAddress = typeof obj.address === 'string' && obj.address.trim() ? obj.address.trim() : rawName;
      if (typeof obj.lat === 'number' && Number.isFinite(obj.lat) && obj.lat >= -90 && obj.lat <= 90) {
        rawLat = obj.lat;
      }
      if (typeof obj.lng === 'number' && Number.isFinite(obj.lng) && obj.lng >= -180 && obj.lng <= 180) {
        rawLng = obj.lng;
      }
    } else {
      return { ok: false, error: 'Location must be provided' };
    }

    if (rawName.length < 3 || rawName.length > 140) {
      return { ok: false, error: 'Location name must be between 3 and 140 characters' };
    }

    if (rawLat !== null && rawLng !== null) {
      return { ok: true, point: { name: rawName, address: rawAddress.slice(0, 200), lat: rawLat, lng: rawLng } };
    }

    const lower = rawName.toLowerCase();
    const matchedKey = Object.keys(SHARED_HUB_COORDS).find((k) => k === lower || lower.includes(k) || k.includes(lower));
    if (matchedKey) {
      const hub = SHARED_HUB_COORDS[matchedKey];
      return { ok: true, point: { name: rawName, address: rawAddress === rawName ? hub.address : rawAddress, lat: hub.lat, lng: hub.lng } };
    }

    // Deterministic metro-bounds coordinate hash when a custom locality string is supplied without map coordinates
    const hash = crypto.createHash('sha256').update(lower).digest();
    const latOffset = (hash[0] / 255) * 0.16;
    const lngOffset = (hash[1] / 255) * 0.18;
    return {
      ok: true,
      point: {
        name: rawName,
        address: rawAddress.slice(0, 200),
        lat: Number((12.88 + latOffset).toFixed(5)),
        lng: Number((77.54 + lngOffset).toFixed(5)),
      },
    };
  }

  function validateSharedRideDateTime(travelDateRaw: unknown, departureTimeRaw: unknown): { ok: true; travelDate: string; departureTime: string } | { ok: false; error: string } {
    if (typeof travelDateRaw !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(travelDateRaw.trim())) {
      return { ok: false, error: 'Travel date must be in YYYY-MM-DD format' };
    }
    const travelDate = travelDateRaw.trim();
    const parsedDate = new Date(`${travelDate}T00:00:00Z`);
    if (Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== travelDate) {
      return { ok: false, error: 'Please select a valid travel calendar date' };
    }
    const todayIso = new Date().toISOString().slice(0, 10);
    if (travelDate < todayIso) {
      return { ok: false, error: 'Travel date cannot be in the past' };
    }

    if (typeof departureTimeRaw !== 'string' || !/^([01]\d|2[0-3]):([0-5]\d)$/.test(departureTimeRaw.trim())) {
      return { ok: false, error: 'Departure time must be in valid 24-hour HH:MM format' };
    }
    return { ok: true, travelDate, departureTime: departureTimeRaw.trim() };
  }

  async function validateDriverAndVehicleForShare(
    userId: string,
    vehicleType: 'bike' | 'car',
    requestedVehicleId?: unknown
  ): Promise<
    | { ok: true; driverProfile: any; vehicle: any }
    | { ok: false; status: number; error: string }
  > {
    const driverProfile = await db.findOne('drivers', { userId });
    if (!driverProfile || !isDriverApproved(driverProfile.verifiedStatus)) {
      return {
        ok: false,
        status: 403,
        error: 'Only admin-approved drivers with verified documents can publish or manage shared rides.',
      };
    }
    if (!driverProfile.licenseNumber || String(driverProfile.licenseNumber).trim().length < 5) {
      return {
        ok: false,
        status: 400,
        error: 'A valid driving licence number is required in your Driver Profile before publishing.',
      };
    }

    const userVehicles = await db.find('vehicles', { userId });
    if (userVehicles.length === 0) {
      return {
        ok: false,
        status: 400,
        error: 'Please register your vehicle details (plate number, RC, and insurance) in Driver Profile first.',
      };
    }

    let chosenVehicle: any = null;
    if (typeof requestedVehicleId === 'string' && requestedVehicleId.trim()) {
      const byId = await db.findById('vehicles', requestedVehicleId.trim());
      if (!byId) {
        return { ok: false, status: 404, error: 'Selected vehicle was not found' };
      }
      if (byId.userId !== userId) {
        return { ok: false, status: 403, error: 'You can only publish shared rides using your own registered vehicle' };
      }
      const vType = String(byId.vehicleType || 'cab').toLowerCase();
      const matchesMode = vehicleType === 'bike' ? vType === 'bike' : vType === 'cab' || vType === 'car';
      if (!matchesMode) {
        return {
          ok: false,
          status: 400,
          error:
            vehicleType === 'bike'
              ? 'Selected vehicle is not registered as a Bike. Update your vehicle or choose Car Share.'
              : 'Selected vehicle is not registered as a Car/Cab. Update your vehicle or choose Bike Share.',
        };
      }
      chosenVehicle = byId;
    } else {
      chosenVehicle =
        userVehicles.find((v) => {
          const vType = String(v.vehicleType || 'cab').toLowerCase();
          return vehicleType === 'bike' ? vType === 'bike' : vType === 'cab' || vType === 'car';
        }) || null;
      if (!chosenVehicle) {
        return {
          ok: false,
          status: 400,
          error:
            vehicleType === 'bike'
              ? 'Bike Share requires a registered Bike in your Driver Profile. Your current vehicle does not match.'
              : 'Car Share requires a registered Car/Cab in your Driver Profile. Your current vehicle does not match.',
        };
      }
    }

    const hasPlate = Boolean(String(chosenVehicle.plateNumber || '').trim().length >= 4);
    const hasModel = Boolean(String(chosenVehicle.model || '').trim());
    const hasRc = Boolean(String(chosenVehicle.rcNumber || chosenVehicle.rcDetails || '').trim());
    const hasInsurance = Boolean(String(chosenVehicle.insuranceNumber || chosenVehicle.insuranceDetails || '').trim());
    if (!hasPlate || !hasModel || !hasRc || !hasInsurance) {
      return {
        ok: false,
        status: 400,
        error: 'Complete vehicle plate number, model, RC, and insurance details in Driver Profile before publishing.',
      };
    }

    return { ok: true, driverProfile, vehicle: chosenVehicle };
  }

  function validateShareSeatCapacity(
    vehicleType: 'bike' | 'car',
    vehicle: any,
    seatsRaw: unknown
  ): { ok: true; totalSeats: number } | { ok: false; error: string } {
    if (typeof seatsRaw !== 'number' || !Number.isInteger(seatsRaw) || !Number.isFinite(seatsRaw)) {
      return { ok: false, error: 'Available passenger seats must be a whole number' };
    }
    if (vehicleType === 'bike') {
      const legalBikeCap = Math.min(1, Math.max(1, Number(vehicle.seatsCapacity) || 1));
      if (seatsRaw !== 1 || seatsRaw > legalBikeCap) {
        return { ok: false, error: 'Bike Share allows a maximum of 1 additional passenger seat.' };
      }
      return { ok: true, totalSeats: 1 };
    }
    const legalCarCap = Math.min(7, Math.max(1, Number(vehicle.seatsCapacity) || 4));
    if (seatsRaw < 1 || seatsRaw > legalCarCap) {
      return {
        ok: false,
        error: `Car Share passenger seats must be between 1 and ${legalCarCap} (within your vehicle's legal seating capacity).`,
      };
    }
    return { ok: true, totalSeats: seatsRaw };
  }

  async function enrichSharedRideForDriver(ride: any, vehiclesById: Map<string, any>, bookings: any[], usersById: Map<string, any>) {
    const confirmedBookings = bookings.filter((b) => b.rideId === ride._id && b.status === 'confirmed');
    const bookedSeatsFromBookings = confirmedBookings.reduce((sum, b) => sum + (Number(b.seatsBooked) || 0), 0);
    const bookedSeatsFromCapacity = Math.max(0, (Number(ride.totalSeats) || 0) - (Number(ride.availableSeats) || 0));
    const bookedSeats = Math.max(bookedSeatsFromBookings, bookedSeatsFromCapacity);
    const hasConfirmedBookings = bookedSeats > 0 || (Number(ride.confirmedBookingsCount) || 0) > 0 || confirmedBookings.length > 0;

    const confirmedPassengers = confirmedBookings.map((b) => {
      const p = usersById.get(b.passengerId);
      return {
        bookingId: b._id,
        passengerId: b.passengerId,
        name: p?.name || 'Verified Passenger',
        phone: p?.phone || '',
        avatarUrl: p?.avatarUrl || '',
        seatsBooked: Number(b.seatsBooked) || 1,
        pickupNote: b.pickupNote || '',
        createdAt: b.createdAt,
      };
    });

    return {
      ...ride,
      vehicle: vehiclesById.get(ride.vehicleId) || null,
      bookedSeats,
      confirmedPassengers,
      canEditFull: !hasConfirmedBookings && !['started', 'completed', 'cancelled'].includes(ride.status),
    };
  }

  app.get('/api/shared-rides', async (req, res) => {
    try {
      const { vehicleType, pickup, destination, date, passengers } = req.query;
      const allShared = await db.find('shared_rides', {}, { travelDate: 1, departureTime: 1 });
      const users = await db.find('users');
      const drivers = await db.find('drivers');
      const vehicles = await db.find('vehicles');

      const userMap = new Map(users.map((u) => [u._id, u]));
      const driverMap = new Map(drivers.map((d) => [d.userId, d]));
      const vehicleMap = new Map(vehicles.map((v) => [v._id, v]));

      const minSeats = passengers ? Math.max(1, Number(passengers) || 1) : 1;
      const pickupFilter = typeof pickup === 'string' ? pickup.trim().toLowerCase() : '';
      const destFilter = typeof destination === 'string' ? destination.trim().toLowerCase() : '';
      const dateFilter = typeof date === 'string' ? date.trim() : '';
      const vtFilter = typeof vehicleType === 'string' ? vehicleType.trim().toLowerCase() : '';

      const results = allShared
        .filter((r) => {
          if (r.status !== 'published') return false;
          if ((Number(r.availableSeats) || 0) < minSeats) return false;
          const driverMeta = driverMap.get(r.driverId);
          if (!driverMeta || !isDriverApproved(driverMeta.verifiedStatus)) return false;
          if ((vtFilter === 'bike' || vtFilter === 'car') && r.vehicleType !== vtFilter) return false;
          if (dateFilter && r.travelDate !== dateFilter) return false;
          if (pickupFilter && !String(r.pickupLocation?.name || '').toLowerCase().includes(pickupFilter)) return false;
          if (destFilter && !String(r.destinationLocation?.name || '').toLowerCase().includes(destFilter)) return false;
          return true;
        })
        .map((r) => {
          const driverUser = userMap.get(r.driverId);
          const driverMeta = driverMap.get(r.driverId);
          return {
            ...r,
            vehicle: vehicleMap.get(r.vehicleId) || null,
            driver: driverUser
              ? {
                  _id: driverUser._id,
                  name: driverUser.name,
                  avatarUrl: driverUser.avatarUrl,
                  verifiedStatus: normalizeVerificationStatus(driverMeta?.verifiedStatus),
                  ratingAverage: Number(driverMeta?.ratingAverage) || 0,
                  ratingCount: Number(driverMeta?.ratingCount) || 0,
                  totalTrips: Number(driverMeta?.totalTrips) || 0,
                }
              : null,
          };
        });

      res.json({ sharedRides: results });
    } catch (err) {
      console.error('List shared rides error:', err);
      res.status(500).json({ error: 'Failed to load shared rides' });
    }
  });

  app.get('/api/shared-rides/my', requireAuth, requireRole('driver', 'admin'), async (req: AuthedRequest, res: Response) => {
    try {
      const userId = req.user!.userId;
      const [mySharedRides, vehicles, bookings, users] = await Promise.all([
        db.find('shared_rides', { driverId: userId }, { createdAt: -1 }),
        db.find('vehicles', { userId }),
        db.find('bookings', { driverId: userId }),
        db.find('users'),
      ]);

      const vehiclesById = new Map(vehicles.map((v) => [v._id, v]));
      const usersById = new Map(users.map((u) => [u._id, sanitizeUser(u)]));

      const enriched = await Promise.all(
        mySharedRides.map((r) => enrichSharedRideForDriver(r, vehiclesById, bookings, usersById))
      );

      const counts = {
        active: enriched.filter((r) => r.status === 'started').length,
        upcoming: enriched.filter((r) => ['published', 'fully_booked', 'draft'].includes(r.status)).length,
        completed: enriched.filter((r) => r.status === 'completed').length,
        cancelled: enriched.filter((r) => r.status === 'cancelled').length,
        total: enriched.length,
      };

      res.json({ sharedRides: enriched, counts });
    } catch (err) {
      console.error('My shared rides error:', err);
      res.status(500).json({ error: 'Failed to load your shared rides' });
    }
  });

  app.post('/api/shared-rides', requireAuth, requireRole('driver', 'admin'), async (req: AuthedRequest, res: Response) => {
    try {
      const userId = req.user!.userId;
      const body = req.body || {};
      const {
        vehicleType,
        vehicleId,
        pickupLocation,
        destinationLocation,
        travelDate,
        departureTime,
        availableSeats,
        totalEstimatedCost,
        pricePerPassenger,
        maxDetourKm,
        instructions,
        status,
      } = body;

      if (typeof vehicleType !== 'string' || !['bike', 'car'].includes(vehicleType.toLowerCase())) {
        res.status(400).json({ error: 'Vehicle type must be either Bike or Car' });
        return;
      }
      const cleanVehicleType = vehicleType.toLowerCase() as 'bike' | 'car';

      const targetStatus = status === undefined ? 'published' : status;
      if (typeof targetStatus !== 'string' || !['published', 'draft'].includes(targetStatus)) {
        res.status(400).json({ error: 'Initial shared ride status must be published or draft' });
        return;
      }

      const eligibility = await validateDriverAndVehicleForShare(userId, cleanVehicleType, vehicleId);
      if (!eligibility.ok) {
        res.status(eligibility.status).json({ error: eligibility.error });
        return;
      }

      const pickupRes = resolveSharedLocationPoint(pickupLocation);
      if (!pickupRes.ok) {
        res.status(400).json({ error: `Pickup location: ${pickupRes.error}` });
        return;
      }
      const destRes = resolveSharedLocationPoint(destinationLocation);
      if (!destRes.ok) {
        res.status(400).json({ error: `Destination: ${destRes.error}` });
        return;
      }
      if (pickupRes.point.name.toLowerCase() === destRes.point.name.toLowerCase()) {
        res.status(400).json({ error: 'Pickup location and destination must be different' });
        return;
      }

      const dtRes = validateSharedRideDateTime(travelDate, departureTime);
      if (!dtRes.ok) {
        res.status(400).json({ error: dtRes.error });
        return;
      }

      const seatRes = validateShareSeatCapacity(cleanVehicleType, eligibility.vehicle, availableSeats);
      if (!seatRes.ok) {
        res.status(400).json({ error: seatRes.error });
        return;
      }

      if (typeof totalEstimatedCost !== 'number' || !Number.isFinite(totalEstimatedCost) || totalEstimatedCost < 20 || totalEstimatedCost > 50000) {
        res.status(400).json({ error: 'Estimated total trip cost must be between ₹20 and ₹50,000' });
        return;
      }
      if (typeof pricePerPassenger !== 'number' || !Number.isFinite(pricePerPassenger) || pricePerPassenger < 10 || pricePerPassenger > totalEstimatedCost) {
        res.status(400).json({ error: 'Price per passenger must be at least ₹10 and cannot exceed total estimated trip cost' });
        return;
      }
      if (typeof maxDetourKm !== 'number' || !Number.isFinite(maxDetourKm) || maxDetourKm < 0 || maxDetourKm > 30) {
        res.status(400).json({ error: 'Maximum route detour distance must be between 0 and 30 km' });
        return;
      }
      if (instructions !== undefined && typeof instructions !== 'string') {
        res.status(400).json({ error: 'Additional instructions must be text' });
        return;
      }

      // Prevent duplicate active/scheduled shared rides for same driver, route, date, and departure time
      const existingSameDriver = await db.find('shared_rides', { driverId: userId });
      const duplicate = existingSameDriver.find(
        (r) =>
          ['draft', 'published', 'fully_booked', 'started'].includes(r.status) &&
          r.travelDate === dtRes.travelDate &&
          r.departureTime === dtRes.departureTime &&
          String(r.pickupLocation?.name || '').toLowerCase() === pickupRes.point.name.toLowerCase() &&
          String(r.destinationLocation?.name || '').toLowerCase() === destRes.point.name.toLowerCase()
      );
      if (duplicate) {
        res.status(409).json({
          error: 'Duplicate shared ride: you already have a scheduled or draft ride on this exact route, date, and departure time.',
        });
        return;
      }

      const rawDist = haversineDistanceKm(
        pickupRes.point.lat,
        pickupRes.point.lng,
        destRes.point.lat,
        destRes.point.lng
      );
      const distanceKm = Math.max(1.5, Math.round(rawDist * 10) / 10);
      const estimatedMinutes = estimateTravelMinutes(distanceKm);

      const created = await db.create('shared_rides', {
        driverId: userId,
        driverProfileId: eligibility.driverProfile._id,
        vehicleId: eligibility.vehicle._id,
        vehicleType: cleanVehicleType,
        pickupLocation: pickupRes.point,
        destinationLocation: destRes.point,
        travelDate: dtRes.travelDate,
        departureTime: dtRes.departureTime,
        totalSeats: seatRes.totalSeats,
        availableSeats: seatRes.totalSeats,
        totalEstimatedCost: Math.round(totalEstimatedCost),
        pricePerPassenger: Math.round(pricePerPassenger),
        maxDetourKm: Math.round(maxDetourKm * 10) / 10,
        instructions: typeof instructions === 'string' ? instructions.trim().slice(0, 400) : '',
        distanceKm,
        estimatedMinutes,
        confirmedBookingsCount: 0,
        status: targetStatus,
      });

      emitGlobalEvent('shared_ride:created', { sharedRideId: created._id, driverId: userId, status: targetStatus });
      res.status(201).json({
        sharedRide: {
          ...created,
          vehicle: eligibility.vehicle,
          bookedSeats: 0,
          confirmedPassengers: [],
          canEditFull: true,
        },
      });
    } catch (err: any) {
      console.error('Create shared ride error:', err);
      res.status(500).json({ error: err?.message || 'Failed to publish shared ride' });
    }
  });

  app.put('/api/shared-rides/:id', requireAuth, requireRole('driver', 'admin'), async (req: AuthedRequest, res: Response) => {
    try {
      const ride = await db.findById('shared_rides', req.params.id);
      if (!ride) {
        res.status(404).json({ error: 'Shared ride not found' });
        return;
      }
      if (ride.driverId !== req.user!.userId && req.user!.role !== 'admin') {
        res.status(403).json({ error: 'Only the ride host can edit this shared ride' });
        return;
      }
      if (['started', 'completed', 'cancelled'].includes(ride.status)) {
        res.status(400).json({ error: `Cannot edit a shared ride that is already ${ride.status}` });
        return;
      }

      const confirmedBookings = await db.find('bookings', { rideId: ride._id, status: 'confirmed' });
      const bookedSeats = Math.max(
        Math.max(0, (Number(ride.totalSeats) || 0) - (Number(ride.availableSeats) || 0)),
        confirmedBookings.reduce((sum, b) => sum + (Number(b.seatsBooked) || 0), 0)
      );
      const hasConfirmedBookings =
        bookedSeats > 0 || (Number(ride.confirmedBookingsCount) || 0) > 0 || confirmedBookings.length > 0;

      const body = req.body || {};
      const nextVehicleType =
        body.vehicleType !== undefined
          ? String(body.vehicleType).toLowerCase()
          : ride.vehicleType;
      if (nextVehicleType !== 'bike' && nextVehicleType !== 'car') {
        res.status(400).json({ error: 'Vehicle type must be either Bike or Car' });
        return;
      }

      const nextPickupRes =
        body.pickupLocation !== undefined
          ? resolveSharedLocationPoint(body.pickupLocation)
          : { ok: true as const, point: ride.pickupLocation };
      if (!nextPickupRes.ok) {
        res.status(400).json({ error: `Pickup location: ${nextPickupRes.error}` });
        return;
      }

      const nextDestRes =
        body.destinationLocation !== undefined
          ? resolveSharedLocationPoint(body.destinationLocation)
          : { ok: true as const, point: ride.destinationLocation };
      if (!nextDestRes.ok) {
        res.status(400).json({ error: `Destination: ${nextDestRes.error}` });
        return;
      }

      if (nextPickupRes.point.name.toLowerCase() === nextDestRes.point.name.toLowerCase()) {
        res.status(400).json({ error: 'Pickup location and destination must be different' });
        return;
      }

      const nextDtRes = validateSharedRideDateTime(
        body.travelDate !== undefined ? body.travelDate : ride.travelDate,
        body.departureTime !== undefined ? body.departureTime : ride.departureTime
      );
      if (!nextDtRes.ok) {
        res.status(400).json({ error: nextDtRes.error });
        return;
      }

      const nextTotalSeatsRaw =
        body.availableSeats !== undefined
          ? body.availableSeats
          : body.totalSeats !== undefined
          ? body.totalSeats
          : ride.totalSeats;
      const nextCostRaw =
        body.totalEstimatedCost !== undefined ? body.totalEstimatedCost : ride.totalEstimatedCost;
      const nextPriceRaw =
        body.pricePerPassenger !== undefined ? body.pricePerPassenger : ride.pricePerPassenger;
      const nextDetourRaw = body.maxDetourKm !== undefined ? body.maxDetourKm : ride.maxDetourKm;
      const nextInstructionsRaw = body.instructions !== undefined ? body.instructions : ride.instructions;

      if (hasConfirmedBookings) {
        if (nextVehicleType !== ride.vehicleType) {
          res.status(409).json({ error: 'Cannot change vehicle type after passengers have confirmed seats' });
          return;
        }
        if (
          nextPickupRes.point.name.toLowerCase() !== String(ride.pickupLocation?.name || '').toLowerCase() ||
          nextDestRes.point.name.toLowerCase() !== String(ride.destinationLocation?.name || '').toLowerCase()
        ) {
          res.status(409).json({ error: 'Cannot change pickup or destination after passengers have confirmed bookings' });
          return;
        }
        if (nextDtRes.travelDate !== ride.travelDate || nextDtRes.departureTime !== ride.departureTime) {
          res.status(409).json({ error: 'Cannot change travel date or departure time after passengers have confirmed bookings' });
          return;
        }
        if (typeof nextPriceRaw === 'number' && nextPriceRaw > Number(ride.pricePerPassenger)) {
          res.status(409).json({ error: 'Cannot increase price per passenger after bookings are confirmed' });
          return;
        }
      }

      const eligibility = await validateDriverAndVehicleForShare(ride.driverId, nextVehicleType, body.vehicleId || ride.vehicleId);
      if (!eligibility.ok) {
        res.status(eligibility.status).json({ error: eligibility.error });
        return;
      }

      const seatRes = validateShareSeatCapacity(nextVehicleType, eligibility.vehicle, nextTotalSeatsRaw);
      if (!seatRes.ok) {
        res.status(400).json({ error: seatRes.error });
        return;
      }
      if (hasConfirmedBookings && seatRes.totalSeats < bookedSeats) {
        res.status(409).json({
          error: `Cannot reduce total seats below ${bookedSeats} because ${bookedSeats} seat(s) are already confirmed`,
        });
        return;
      }

      if (typeof nextCostRaw !== 'number' || !Number.isFinite(nextCostRaw) || nextCostRaw < 20 || nextCostRaw > 50000) {
        res.status(400).json({ error: 'Estimated total trip cost must be between ₹20 and ₹50,000' });
        return;
      }
      if (typeof nextPriceRaw !== 'number' || !Number.isFinite(nextPriceRaw) || nextPriceRaw < 10 || nextPriceRaw > nextCostRaw) {
        res.status(400).json({ error: 'Price per passenger must be at least ₹10 and cannot exceed total estimated trip cost' });
        return;
      }
      if (typeof nextDetourRaw !== 'number' || !Number.isFinite(nextDetourRaw) || nextDetourRaw < 0 || nextDetourRaw > 30) {
        res.status(400).json({ error: 'Maximum route detour distance must be between 0 and 30 km' });
        return;
      }
      if (typeof nextInstructionsRaw !== 'string') {
        res.status(400).json({ error: 'Additional instructions must be text' });
        return;
      }

      // Duplicate check excluding current ride
      const sameDriverRides = await db.find('shared_rides', { driverId: ride.driverId });
      const duplicate = sameDriverRides.find(
        (r) =>
          r._id !== ride._id &&
          ['draft', 'published', 'fully_booked', 'started'].includes(r.status) &&
          r.travelDate === nextDtRes.travelDate &&
          r.departureTime === nextDtRes.departureTime &&
          String(r.pickupLocation?.name || '').toLowerCase() === nextPickupRes.point.name.toLowerCase() &&
          String(r.destinationLocation?.name || '').toLowerCase() === nextDestRes.point.name.toLowerCase()
      );
      if (duplicate) {
        res.status(409).json({ error: 'Another active or scheduled shared ride already exists for this route and time.' });
        return;
      }

      const nextAvailableSeats = Math.max(0, seatRes.totalSeats - bookedSeats);
      let nextStatus = ride.status;
      if (ride.status === 'published' && nextAvailableSeats === 0) {
        nextStatus = 'fully_booked';
      } else if (ride.status === 'fully_booked' && nextAvailableSeats > 0) {
        nextStatus = 'published';
      }

      const rawDist = haversineDistanceKm(
        nextPickupRes.point.lat,
        nextPickupRes.point.lng,
        nextDestRes.point.lat,
        nextDestRes.point.lng
      );
      const distanceKm = Math.max(1.5, Math.round(rawDist * 10) / 10);
      const estimatedMinutes = estimateTravelMinutes(distanceKm);

      const updated = await db.updateById('shared_rides', ride._id, {
        vehicleId: eligibility.vehicle._id,
        vehicleType: nextVehicleType,
        pickupLocation: nextPickupRes.point,
        destinationLocation: nextDestRes.point,
        travelDate: nextDtRes.travelDate,
        departureTime: nextDtRes.departureTime,
        totalSeats: seatRes.totalSeats,
        availableSeats: nextAvailableSeats,
        totalEstimatedCost: Math.round(nextCostRaw),
        pricePerPassenger: Math.round(nextPriceRaw),
        maxDetourKm: Math.round(nextDetourRaw * 10) / 10,
        instructions: nextInstructionsRaw.trim().slice(0, 400),
        distanceKm,
        estimatedMinutes,
        status: nextStatus,
      });

      emitGlobalEvent('shared_ride:updated', { sharedRideId: ride._id, status: nextStatus });
      res.json({
        sharedRide: {
          ...updated,
          vehicle: eligibility.vehicle,
          bookedSeats,
          canEditFull: !hasConfirmedBookings,
        },
      });
    } catch (err: any) {
      console.error('Update shared ride error:', err);
      res.status(500).json({ error: err?.message || 'Failed to update shared ride' });
    }
  });

  app.patch('/api/shared-rides/:id/status', requireAuth, requireRole('driver', 'admin'), async (req: AuthedRequest, res: Response) => {
    try {
      const ride = await db.findById('shared_rides', req.params.id);
      if (!ride) {
        res.status(404).json({ error: 'Shared ride not found' });
        return;
      }
      if (ride.driverId !== req.user!.userId && req.user!.role !== 'admin') {
        res.status(403).json({ error: 'Only the ride host can update this shared ride status' });
        return;
      }

      const { status } = req.body || {};
      const validStatuses = ['draft', 'published', 'fully_booked', 'started', 'completed', 'cancelled'];
      if (typeof status !== 'string' || !validStatuses.includes(status)) {
        res.status(400).json({ error: 'Invalid shared ride status' });
        return;
      }

      const allowedTransitions: Record<string, string[]> = {
        draft: ['published', 'cancelled'],
        published: ['fully_booked', 'started', 'cancelled', 'draft'],
        fully_booked: ['published', 'started', 'cancelled'],
        started: ['completed', 'cancelled'],
        completed: [],
        cancelled: [],
      };

      const currentStatus = String(ride.status || 'published');
      if (status === currentStatus) {
        res.json({ sharedRide: ride });
        return;
      }
      if (!allowedTransitions[currentStatus]?.includes(status)) {
        res.status(400).json({ error: `Cannot transition shared ride from ${currentStatus} to ${status}` });
        return;
      }

      const confirmedBookings = await db.find('bookings', { rideId: ride._id, status: 'confirmed' });
      const bookedSeats = Math.max(
        Math.max(0, (Number(ride.totalSeats) || 0) - (Number(ride.availableSeats) || 0)),
        confirmedBookings.reduce((sum, b) => sum + (Number(b.seatsBooked) || 0), 0)
      );

      if (status === 'draft' && bookedSeats > 0) {
        res.status(409).json({ error: 'Cannot move a shared ride with confirmed passengers back to draft' });
        return;
      }
      if (status === 'published' && currentStatus === 'fully_booked' && Number(ride.availableSeats) <= 0) {
        res.status(400).json({ error: 'Cannot mark fully booked ride as published while 0 seats remain' });
        return;
      }
      if (status === 'published' && currentStatus === 'draft') {
        const eligibility = await validateDriverAndVehicleForShare(ride.driverId, ride.vehicleType, ride.vehicleId);
        if (!eligibility.ok) {
          res.status(eligibility.status).json({ error: eligibility.error });
          return;
        }
      }

      const updated = await db.updateById('shared_rides', ride._id, { status });
      emitGlobalEvent('shared_ride:updated', { sharedRideId: ride._id, status });
      res.json({ sharedRide: updated });
    } catch (err: any) {
      console.error('Update shared ride status error:', err);
      res.status(500).json({ error: err?.message || 'Failed to update shared ride status' });
    }
  });

  // ==========================================
  // BOOKINGS & SERVER-SIDE PRICING / COUPONS
  // ==========================================
  app.get('/api/bookings/my', requireAuth, async (req: AuthedRequest, res: Response) => {
    const bookings = await db.find('bookings', { passengerId: req.user!.userId }, { createdAt: -1 });
    const rides = await db.find('rides');
    const users = await db.find('users');
    const drivers = await db.find('drivers');
    const vehicles = await db.find('vehicles');
    const reviews = await db.find('reviews', { reviewerId: req.user!.userId });

    const rideMap = new Map(rides.map((r) => [r._id, r]));
    const userMap = new Map(users.map((u) => [u._id, sanitizeUser(u)]));
    const driverMap = new Map(drivers.map((d) => [d.userId, d]));
    const vehicleMap = new Map(vehicles.map((v) => [v._id, v]));
    const reviewedBookingIds = new Set(reviews.map((rv) => rv.bookingId));

    const enriched = bookings.map((b) => {
      const ride = rideMap.get(b.rideId) || null;
      const driverUser = userMap.get(b.driverId) || null;
      const driverMeta = driverMap.get(b.driverId) || null;
      const vehicle = ride ? vehicleMap.get(ride.vehicleId) || null : null;
      return {
        ...b,
        ride,
        driver: driverUser ? { ...driverUser, driverMeta } : null,
        vehicle,
        hasReviewed: reviewedBookingIds.has(b._id),
      };
    });

    res.json({ bookings: enriched });
  });

  app.get('/api/bookings/driver', requireAuth, requireRole('driver', 'admin'), async (req: AuthedRequest, res: Response) => {
    const bookings = await db.find('bookings', { driverId: req.user!.userId }, { createdAt: -1 });
    const rides = await db.find('rides');
    const users = await db.find('users');
    const reviews = await db.find('reviews', { reviewerId: req.user!.userId });

    const rideMap = new Map(rides.map((r) => [r._id, r]));
    const userMap = new Map(users.map((u) => [u._id, sanitizeUser(u)]));
    const reviewedBookingIds = new Set(reviews.map((rv) => rv.bookingId));

    const enriched = bookings.map((b) => ({
      ...b,
      ride: rideMap.get(b.rideId) || null,
      passenger: userMap.get(b.passengerId) || null,
      hasReviewed: reviewedBookingIds.has(b._id),
    }));

    res.json({ bookings: enriched });
  });

  app.post('/api/bookings', requireAuth, async (req: AuthedRequest, res: Response) => {
    try {
      if (req.user!.role === 'driver') {
        res.status(403).json({
          error: 'Driver accounts cannot book passenger seats. Please sign in with a Customer account.',
        });
        return;
      }

      const { rideId, seatsBooked, couponCode, redeemPoints, useWalletCredits, pickupNote } = req.body || {};
      if (typeof rideId !== 'string' || !rideId) {
        res.status(400).json({ error: 'Ride ID is required' });
        return;
      }

      const ride = await db.findById('rides', rideId);
      if (!ride || (ride.status !== 'scheduled' && ride.status !== 'active')) {
        res.status(404).json({ error: 'Ride is no longer available for booking' });
        return;
      }
      if (ride.driverId === req.user!.userId) {
        res.status(400).json({ error: 'You cannot book seats on your own ride' });
        return;
      }

      const rideDriver = await db.findOne('drivers', { userId: ride.driverId });
      if (!rideDriver || !isDriverApproved(rideDriver.verifiedStatus)) {
        res.status(400).json({ error: 'This driver is pending verification and cannot accept ride requests yet.' });
        return;
      }
      if (!rideDriver.isOnline) {
        res.status(400).json({ error: 'This driver is currently offline and not accepting ride requests.' });
        return;
      }

      const seats = Math.max(1, Math.min(6, Number(seatsBooked) || 1));
      if (ride.availableSeats < seats) {
        res.status(400).json({ error: `Only ${ride.availableSeats} seat(s) left on this ride` });
        return;
      }

      const user = await db.findById('users', req.user!.userId);
      if (!user) {
        res.status(404).json({ error: 'User not found' });
        return;
      }

      const originalAmount = seats * Number(ride.pricePerSeat);
      let discountAmount = 0;
      let appliedCoupon: any = null;

      if (typeof couponCode === 'string' && couponCode.trim()) {
        const evalRes = await evaluateCouponServer(couponCode, user._id, originalAmount);
        if (!evalRes.valid) {
          res.status(400).json({ error: evalRes.error || 'Invalid coupon code' });
          return;
        }
        discountAmount = evalRes.discountAmount;
        appliedCoupon = evalRes.coupon;
      }

      let afterCoupon = Math.max(0, originalAmount - discountAmount);

      // Reward points redemption: 10 points = ₹5 (max 30% of original fare)
      let pointsRedeemed = 0;
      let pointsDiscountAmount = 0;
      if (redeemPoints && (Number(user.rewardPoints) || 0) >= 10) {
        const requestedPts = typeof redeemPoints === 'number' ? Math.floor(redeemPoints / 10) * 10 : Number(user.rewardPoints);
        const maxRedeemDiscount = Math.min(afterCoupon, Math.round(originalAmount * 0.3));
        const maxPtsAllowed = Math.floor(maxRedeemDiscount / 5) * 10;
        pointsRedeemed = Math.min(Math.floor((Number(user.rewardPoints) || 0) / 10) * 10, requestedPts, maxPtsAllowed);
        pointsDiscountAmount = (pointsRedeemed / 10) * 5;
        afterCoupon = Math.max(0, afterCoupon - pointsDiscountAmount);
      }

      // Wallet referral credits
      let creditsUsed = 0;
      if (useWalletCredits && (Number(user.walletCredits) || 0) > 0 && afterCoupon > 0) {
        creditsUsed = Math.min(Number(user.walletCredits), afterCoupon);
      }

      const finalAmount = Math.max(0, afterCoupon - creditsUsed);

      // Reserve seats immediately on request
      await db.updateById('rides', ride._id, {
        availableSeats: ride.availableSeats - seats,
      });

      const booking = await db.create('bookings', {
        rideId: ride._id,
        passengerId: user._id,
        driverId: ride.driverId,
        seatsBooked: seats,
        originalAmount,
        discountAmount,
        pointsRedeemed,
        pointsDiscountAmount,
        creditsUsed,
        finalAmount,
        couponCode: appliedCoupon ? appliedCoupon.code : null,
        status: 'pending',
        pickupNote: typeof pickupNote === 'string' ? pickupNote.trim().slice(0, 200) : '',
        passengerLiveLocation: { lat: null, lng: null, sharing: false, updatedAt: null },
      });

      // Deduct points / credits / coupon usage
      const userUpdates: Record<string, any> = {};
      if (pointsRedeemed > 0) {
        userUpdates.rewardPoints = (Number(user.rewardPoints) || 0) - pointsRedeemed;
        userUpdates.rewardTier = calculateRewardTier(userUpdates.rewardPoints);
        await db.create('rewards', {
          userId: user._id,
          type: 'redeem',
          points: pointsRedeemed,
          description: `Redeemed ₹${pointsDiscountAmount} discount on ride booking`,
          referenceId: booking._id,
        });
      }
      if (creditsUsed > 0) {
        userUpdates.walletCredits = (Number(user.walletCredits) || 0) - creditsUsed;
      }
      if (appliedCoupon) {
        await db.create('couponredemptions', {
          couponId: appliedCoupon._id,
          couponCode: appliedCoupon.code,
          userId: user._id,
          bookingId: booking._id,
          discountAmount,
        });
        await db.updateById('coupons', appliedCoupon._id, {
          usedCount: (Number(appliedCoupon.usedCount) || 0) + 1,
        });
        if (appliedCoupon.category === 'welcome') {
          userUpdates.welcomeCouponClaimed = true;
        }
      }
      if (Object.keys(userUpdates).length > 0) {
        await db.updateById('users', user._id, userUpdates);
      }

      await emitUserNotification(ride.driverId, {
        type: 'booking_request',
        title: 'New Seat Booking Request',
        message: `${user.name} requested ${seats} seat(s) for ${ride.origin.name} → ${ride.destination.name}.`,
        metadata: { rideId: ride._id, bookingId: booking._id },
      });

      emitGlobalEvent('booking:created', { rideId: ride._id, bookingId: booking._id });
      res.status(201).json({ booking });
    } catch (err) {
      console.error('Create booking error:', err);
      res.status(500).json({ error: 'Failed to submit booking request' });
    }
  });

  app.patch('/api/bookings/:id/status', requireAuth, async (req: AuthedRequest, res: Response) => {
    const booking = await db.findById('bookings', req.params.id);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found' });
      return;
    }

    const { status } = req.body || {};
    const userId = req.user!.userId;
    const isDriver = booking.driverId === userId || req.user!.role === 'admin';
    const isPassenger = booking.passengerId === userId || req.user!.role === 'admin';

    if ((status === 'confirmed' || status === 'rejected') && !isDriver) {
      res.status(403).json({ error: 'Only the driver can accept or reject requests' });
      return;
    }
    if (status === 'cancelled' && !isPassenger && !isDriver) {
      res.status(403).json({ error: 'Not authorized to cancel this booking' });
      return;
    }
    if (!['confirmed', 'rejected', 'cancelled'].includes(status)) {
      res.status(400).json({ error: 'Invalid booking status' });
      return;
    }
    if (booking.status === 'completed' || booking.status === 'cancelled' || booking.status === 'rejected') {
      res.status(400).json({ error: `Booking is already ${booking.status}` });
      return;
    }

    if (status === 'confirmed' && req.user!.role === 'driver') {
      const driverProfile = await db.findOne('drivers', { userId });
      if (!driverProfile || !isDriverApproved(driverProfile.verifiedStatus)) {
        res.status(403).json({ error: 'Only approved drivers can accept ride requests.' });
        return;
      }
      if (!driverProfile.isOnline) {
        res.status(403).json({ error: 'Switch your availability status to Online before accepting ride requests.' });
        return;
      }
    }

    const ride = await db.findById('rides', booking.rideId);
    const updatedBooking = await db.updateById('bookings', booking._id, { status });

    if (status === 'rejected' || status === 'cancelled') {
      if (ride) {
        await db.updateById('rides', ride._id, {
          availableSeats: Math.min(ride.totalSeats, (Number(ride.availableSeats) || 0) + Number(booking.seatsBooked)),
        });
      }
      // Refund wallet credits & reward points
      const pUser = await db.findById('users', booking.passengerId);
      if (pUser && (booking.creditsUsed > 0 || booking.pointsRedeemed > 0)) {
        const newPts = (Number(pUser.rewardPoints) || 0) + (Number(booking.pointsRedeemed) || 0);
        await db.updateById('users', pUser._id, {
          walletCredits: (Number(pUser.walletCredits) || 0) + (Number(booking.creditsUsed) || 0),
          rewardPoints: newPts,
          rewardTier: calculateRewardTier(newPts),
        });
      }
    }

    if (status === 'confirmed') {
      await emitUserNotification(booking.passengerId, {
        type: 'booking_confirmed',
        title: 'Booking Confirmed!',
        message: `Your seat(s) for ${ride?.origin?.name || 'pickup'} → ${ride?.destination?.name || 'drop'} have been accepted.`,
        metadata: { bookingId: booking._id, rideId: booking.rideId },
      });
    } else if (status === 'rejected') {
      await emitUserNotification(booking.passengerId, {
        type: 'booking_rejected',
        title: 'Booking Declined',
        message: `The driver could not accommodate your request for ${ride?.origin?.name || 'this ride'}. Any credits/points were refunded.`,
        metadata: { bookingId: booking._id, rideId: booking.rideId },
      });
    } else if (status === 'cancelled') {
      await emitUserNotification(booking.driverId, {
        type: 'ride_cancelled',
        title: 'Passenger Cancelled Booking',
        message: `${booking.seatsBooked} seat(s) released back onto ${ride?.origin?.name || 'your ride'}.`,
        metadata: { bookingId: booking._id, rideId: booking.rideId },
      });
    }

    emitRideEvent(booking.rideId, 'booking:updated', { bookingId: booking._id, status });
    res.json({ booking: updatedBooking });
  });

  // ==========================================
  // OFFERS, COUPONS, REFERRALS & REWARDS
  // ==========================================
  app.get('/api/offers', async (req, res) => {
    const coupons = await db.find('coupons', {}, { createdAt: -1 });
    const today = new Date().toISOString().slice(0, 10);

    let redeemedCodes = new Set<string>();
    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith('Bearer ')) {
      const { verifyToken } = await import('./auth.ts');
      const payload = verifyToken(authHeader.slice(7));
      if (payload) {
        const redemptions = await db.find('couponredemptions', { userId: payload.userId });
        redeemedCodes = new Set(redemptions.map((r) => r.couponCode));
      }
    }

    const enriched = coupons.map((c) => {
      let computedStatus = 'active';
      if (!c.isActive) computedStatus = 'inactive';
      else if (c.expiryDate && today > c.expiryDate) computedStatus = 'expired';
      else if (c.startDate && today < c.startDate) computedStatus = 'upcoming';
      else if (c.usedCount >= c.usageLimit) computedStatus = 'exhausted';

      return {
        ...c,
        computedStatus,
        alreadyRedeemed: redeemedCodes.has(c.code),
      };
    });

    res.json({ offers: enriched });
  });

  app.post('/api/offers/validate', requireAuth, async (req: AuthedRequest, res: Response) => {
    const { code, amount } = req.body || {};
    const numAmount = Math.max(0, Number(amount) || 0);
    const result = await evaluateCouponServer(code, req.user!.userId, numAmount);
    if (!result.valid) {
      res.status(400).json({ valid: false, error: result.error });
      return;
    }
    res.json({
      valid: true,
      coupon: result.coupon,
      originalAmount: numAmount,
      discountAmount: result.discountAmount,
      finalAmount: Math.max(0, numAmount - result.discountAmount),
    });
  });

  app.get('/api/referrals', requireAuth, async (req: AuthedRequest, res: Response) => {
    const user = await db.findById('users', req.user!.userId);
    const referrals = await db.find('referrals', { referrerId: req.user!.userId }, { createdAt: -1 });
    const users = await db.find('users');
    const userMap = new Map(users.map((u) => [u._id, u]));

    const history: any[] = referrals.map((r: any) => {
      const referred = userMap.get(r.referredUserId);
      return {
        ...r,
        referredUserName: referred?.name || 'Commuter',
        referredUserEmail: referred?.email || '',
      };
    });

    const totalEarned = history
      .filter((h) => h.status === 'credited')
      .reduce((acc, h) => acc + (Number(h.rewardAmount) || 0), 0);

    res.json({
      referralCode: user?.referralCode || '',
      walletCredits: Number(user?.walletCredits) || 0,
      totalEarned,
      history,
    });
  });

  app.get('/api/rewards', requireAuth, async (req: AuthedRequest, res: Response) => {
    const user = await db.findById('users', req.user!.userId);
    const history = await db.find('rewards', { userId: req.user!.userId }, { createdAt: -1 });
    const points = Number(user?.rewardPoints) || 0;
    const tier = calculateRewardTier(points);

    const tiers = [
      { name: 'Bronze', minPoints: 0, perks: 'Earn 10+ pts per trip · Standard support' },
      { name: 'Silver', minPoints: 200, perks: 'Priority seat confirmation · 5% bonus points' },
      { name: 'Gold', minPoints: 500, perks: 'Zero cancellation fee · 10% bonus points' },
      { name: 'Platinum', minPoints: 1000, perks: 'VIP verified badge · Exclusive festival passes' },
    ];

    res.json({
      points,
      tier,
      conversionRate: '10 points = ₹5 ride discount',
      tiers,
      history,
    });
  });

  // ==========================================
  // NOTIFICATIONS, REVIEWS, SAFETY & CONTACT
  // ==========================================
  app.get('/api/notifications', requireAuth, async (req: AuthedRequest, res: Response) => {
    const notifications = await db.find('notifications', { userId: req.user!.userId }, { createdAt: -1 });
    res.json({ notifications });
  });

  app.patch('/api/notifications/read-all', requireAuth, async (req: AuthedRequest, res: Response) => {
    await db.updateMany('notifications', { userId: req.user!.userId, isRead: false }, { isRead: true });
    res.json({ ok: true });
  });

  app.patch('/api/notifications/:id/read', requireAuth, async (req: AuthedRequest, res: Response) => {
    const notif = await db.findById('notifications', req.params.id);
    if (!notif || notif.userId !== req.user!.userId) {
      res.status(404).json({ error: 'Notification not found' });
      return;
    }
    const updated = await db.updateById('notifications', notif._id, { isRead: true });
    res.json({ notification: updated });
  });

  app.get('/api/reviews/user/:userId', async (req, res) => {
    const reviews = await db.find('reviews', { revieweeId: req.params.userId }, { createdAt: -1 });
    const users = await db.find('users');
    const userMap = new Map(users.map((u) => [u._id, u]));
    const enriched = reviews.map((rv) => ({
      ...rv,
      reviewerName: userMap.get(rv.reviewerId)?.name || 'Commuter',
    }));
    res.json({ reviews: enriched });
  });

  app.post('/api/reviews', requireAuth, async (req: AuthedRequest, res: Response) => {
    const { bookingId, rating, comment } = req.body || {};
    if (typeof bookingId !== 'string' || typeof rating !== 'number' || rating < 1 || rating > 5) {
      res.status(400).json({ error: 'Valid booking ID and 1–5 star rating required' });
      return;
    }

    const booking = await db.findById('bookings', bookingId);
    if (!booking || booking.status !== 'completed') {
      res.status(400).json({ error: 'Reviews are allowed only after a ride is completed' });
      return;
    }

    const reviewerId = req.user!.userId;
    let reviewerRole: 'passenger' | 'driver';
    let revieweeId: string;

    if (booking.passengerId === reviewerId) {
      reviewerRole = 'passenger';
      revieweeId = booking.driverId;
    } else if (booking.driverId === reviewerId) {
      reviewerRole = 'driver';
      revieweeId = booking.passengerId;
    } else {
      res.status(403).json({ error: 'You are not a participant in this booking' });
      return;
    }

    const duplicate = await db.findOne('reviews', { bookingId, reviewerId });
    if (duplicate) {
      res.status(409).json({ error: 'You have already submitted a review for this ride' });
      return;
    }

    const review = await db.create('reviews', {
      rideId: booking.rideId,
      bookingId,
      reviewerId,
      revieweeId,
      reviewerRole,
      rating: Math.round(rating),
      comment: typeof comment === 'string' ? comment.trim().slice(0, 500) : '',
    });

    // Update Driver average rating if reviewee is a driver
    const driverProfile = await db.findOne('drivers', { userId: revieweeId });
    if (driverProfile) {
      const allReviews = await db.find('reviews', { revieweeId });
      const avg =
        allReviews.length > 0
          ? Math.round((allReviews.reduce((s, r) => s + Number(r.rating), 0) / allReviews.length) * 10) / 10
          : 5.0;
      await db.updateById('drivers', driverProfile._id, {
        ratingAverage: avg,
        ratingCount: allReviews.length,
      });
    }

    res.status(201).json({ review });
  });

  app.post('/api/safety/report', requireAuth, async (req: AuthedRequest, res: Response) => {
    const { reportedUserId, rideId, category, description } = req.body || {};
    if (typeof description !== 'string' || description.trim().length < 5) {
      res.status(400).json({ error: 'Please provide a clear description (at least 5 characters)' });
      return;
    }
    const validCategories = ['unsafe_driving', 'harassment', 'no_show', 'fraud', 'other'];
    const report = await db.create('reports', {
      reporterId: req.user!.userId,
      reportedUserId: typeof reportedUserId === 'string' && reportedUserId ? reportedUserId : null,
      rideId: typeof rideId === 'string' && rideId ? rideId : null,
      category: validCategories.includes(category) ? category : 'other',
      description: description.trim().slice(0, 1000),
      status: 'open',
      adminNotes: '',
    });
    res.status(201).json({ report, message: 'Safety report submitted for administrator review.' });
  });

  app.get('/api/safety/reports/my', requireAuth, async (req: AuthedRequest, res: Response) => {
    const reports = await db.find('reports', { reporterId: req.user!.userId }, { createdAt: -1 });
    res.json({ reports });
  });

  app.post('/api/contact', async (req, res) => {
    const { name, email, subject, message, type } = req.body || {};
    if (
      typeof name !== 'string' ||
      typeof email !== 'string' ||
      typeof message !== 'string' ||
      name.trim().length < 2 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
      message.trim().length < 5
    ) {
      res.status(400).json({ error: 'Please provide a valid name, email, and message' });
      return;
    }

    const saved = await db.create('contactmessages', {
      name: name.trim(),
      email: email.trim().toLowerCase(),
      subject: typeof subject === 'string' && subject.trim() ? subject.trim() : 'General Inquiry',
      message: message.trim().slice(0, 1500),
      type: ['support', 'feedback', 'partnership'].includes(type) ? type : 'support',
    });
    res.status(201).json({ contact: saved, message: 'Thank you! Your message has been recorded.' });
  });

  // ==========================================
  // ADMIN CONSOLE & BOOTSTRAP
  // ==========================================
  app.get('/api/admin/bootstrap-status', async (_req, res) => {
    const state = await getAdminPasscodeState();
    res.json({
      envConfigured: state.envConfigured,
      claimed: state.claimedInDb,
    });
  });

  app.post('/api/admin/claim', async (req, res) => {
    try {
      const { passcode, email, name } = req.body || {};
      if (typeof passcode !== 'string' || passcode.trim().length < 6) {
        res.status(400).json({ error: 'Admin passcode must be at least 6 characters' });
        return;
      }

      const state = await getAdminPasscodeState();
      const envPass = process.env.ADMIN_PASSCODE?.trim() || '';

      if (state.envConfigured) {
        if (passcode.trim() !== envPass) {
          res.status(403).json({ error: 'Invalid admin passcode' });
          return;
        }
      } else if (!state.claimedInDb) {
        // First-run setup: atomically hash & persist user-chosen passcode
        const hash = await bcrypt.hash(passcode.trim(), 10);
        await db.create('systemconfigs', { key: 'adminPasscodeHash', value: hash });
      } else {
        const ok = await bcrypt.compare(passcode.trim(), state.storedHash!);
        if (!ok) {
          res.status(403).json({ error: 'Incorrect admin passcode' });
          return;
        }
      }

      const adminEmail =
        typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
          ? email.trim().toLowerCase()
          : 'admin@commuteshare.local';

      let adminUser = await db.findOne('users', { email: adminEmail });
      if (!adminUser) {
        const pwHash = await bcrypt.hash(crypto.randomBytes(16).toString('hex'), 10);
        adminUser = await db.create('users', {
          name: typeof name === 'string' && name.trim() ? name.trim() : 'Platform Administrator',
          email: adminEmail,
          passwordHash: pwHash,
          phone: '+91 80000 00000',
          role: 'admin',
          avatarUrl: '',
          preferredLanguage: 'en',
          preferredTheme: 'light',
          referralCode: generateReferralCode('ADM'),
          walletCredits: 0,
          rewardPoints: 0,
          rewardTier: 'Platinum',
          emergencyContact: { name: '', phone: '', relation: '' },
          welcomeCouponClaimed: true,
          isSuspended: false,
        });
      } else if (adminUser.role !== 'admin') {
        adminUser = (await db.updateById('users', adminUser._id, { role: 'admin' }))!;
      }

      const token = signToken({ userId: adminUser._id, role: 'admin', email: adminUser.email });
      res.json({ token, user: sanitizeUser(adminUser) });
    } catch (err) {
      console.error('Admin claim error:', err);
      res.status(500).json({ error: 'Admin verification failed' });
    }
  });

  app.get('/api/admin/overview', requireAuth, requireRole('admin'), async (_req, res) => {
    const [users, drivers, vehicles, driverDocs, rides, bookings, coupons, redemptions, referrals, rewards, reports, contacts] =
      await Promise.all([
        db.find('users', {}, { createdAt: -1 }),
        db.find('drivers'),
        db.find('vehicles'),
        db.find('driverdocuments', {}, { createdAt: -1 }),
        db.find('rides', {}, { createdAt: -1 }),
        db.find('bookings', {}, { createdAt: -1 }),
        db.find('coupons', {}, { createdAt: -1 }),
        db.find('couponredemptions'),
        db.find('referrals', {}, { createdAt: -1 }),
        db.find('rewards', {}, { createdAt: -1 }),
        db.find('reports', {}, { createdAt: -1 }),
        db.find('contactmessages', {}, { createdAt: -1 }),
      ]);

    const userMap = new Map(users.map((u) => [u._id, sanitizeUser(u)]));
    const driverMap = new Map(drivers.map((d) => [d.userId, sanitizeDriverRecord(d)]));
    const docsByUser = new Map<string, any[]>();
    for (const doc of driverDocs) {
      const list = docsByUser.get(doc.userId) || [];
      list.push(sanitizeDriverDoc(doc));
      docsByUser.set(doc.userId, list);
    }
    const vehiclesByUser = new Map<string, any[]>();
    for (const v of vehicles) {
      const list = vehiclesByUser.get(v.userId) || [];
      list.push(v);
      vehiclesByUser.set(v.userId, list);
    }

    const stats = {
      totalUsers: users.length,
      totalDrivers: users.filter((u) => u.role === 'driver').length,
      totalPassengers: users.filter((u) => u.role === 'passenger').length,
      totalRides: rides.length,
      activeBookings: bookings.filter((b) => b.status === 'pending' || b.status === 'confirmed').length,
      completedRides: rides.filter((r) => r.status === 'completed').length,
      totalCouponRedemptions: redemptions.length,
      totalReferralRewards: referrals
        .filter((r) => r.status === 'credited')
        .reduce((sum, r) => sum + (Number(r.rewardAmount) || 0), 0),
    };

    res.json({
      stats,
      users: users.map((u) => ({
        ...sanitizeUser(u),
        driverMeta: driverMap.get(u._id) || null,
        driverVehicles: vehiclesByUser.get(u._id) || [],
        driverDocuments: docsByUser.get(u._id) || [],
      })),
      vehicles,
      rides: rides.map((r) => ({ ...r, driver: userMap.get(r.driverId) || null })),
      bookings: bookings.map((b) => ({
        ...b,
        passenger: userMap.get(b.passengerId) || null,
        driver: userMap.get(b.driverId) || null,
      })),
      coupons,
      referrals,
      rewards: rewards.slice(0, 40),
      reports: reports.map((rp) => ({ ...rp, reporter: userMap.get(rp.reporterId) || null })),
      contacts,
    });
  });

  app.patch('/api/admin/users/:id', requireAuth, requireRole('admin'), async (req, res) => {
    const { isSuspended, rewardPointsDelta } = req.body || {};
    const target = await db.findById('users', req.params.id);
    if (!target) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    const updates: Record<string, any> = {};
    if (typeof isSuspended === 'boolean') updates.isSuspended = isSuspended;
    if (typeof rewardPointsDelta === 'number' && Number.isFinite(rewardPointsDelta)) {
      const nextPts = Math.max(0, (Number(target.rewardPoints) || 0) + Math.round(rewardPointsDelta));
      updates.rewardPoints = nextPts;
      updates.rewardTier = calculateRewardTier(nextPts);
      await db.create('rewards', {
        userId: target._id,
        type: rewardPointsDelta >= 0 ? 'earn' : 'redeem',
        points: Math.abs(Math.round(rewardPointsDelta)),
        description: 'Administrator reward adjustment',
        referenceId: 'admin',
      });
    }

    const updated = await db.updateById('users', target._id, updates);
    res.json({ user: sanitizeUser(updated) });
  });

  app.patch('/api/admin/drivers/:userId/verify', requireAuth, requireRole('admin'), async (req, res) => {
    const { verifiedStatus, verificationNotes } = req.body || {};
    if (!['pending', 'approved', 'verified', 'rejected'].includes(verifiedStatus)) {
      res.status(400).json({ error: 'Invalid verification status' });
      return;
    }
    const normalizedStatus = normalizeVerificationStatus(verifiedStatus);
    const driver = await db.findOne('drivers', { userId: req.params.userId });
    if (!driver) {
      res.status(404).json({ error: 'Driver profile not found' });
      return;
    }
    const notes = typeof verificationNotes === 'string' ? verificationNotes.trim().slice(0, 300) : '';
    const updated = await db.updateById('drivers', driver._id, {
      verifiedStatus: normalizedStatus,
      ...(notes ? { verificationNotes: notes } : {}),
    });

    await db.updateMany(
      'driverdocuments',
      { userId: req.params.userId },
      { status: normalizedStatus, ...(notes ? { reviewNote: notes } : {}) }
    );

    await emitUserNotification(req.params.userId, {
      type: 'safety',
      title: `Driver Verification: ${normalizedStatus.toUpperCase()}`,
      message:
        normalizedStatus === 'approved'
          ? 'Your driver documents have been approved by CommuteShare Admin. You can now go Online and accept ride requests!'
          : normalizedStatus === 'rejected'
          ? `Your driver verification was rejected.${notes ? ` Reason: ${notes}` : ' Please upload updated documents in your Driver Profile.'}`
          : 'Your driver verification status was set to Pending.',
    });
    res.json({ driver: sanitizeDriverRecord(updated) });
  });

  app.post('/api/admin/coupons', requireAuth, requireRole('admin'), async (req, res) => {
    const {
      code,
      title,
      description,
      category,
      discountType,
      discountValue,
      maxDiscount,
      minBookingAmount,
      startDate,
      expiryDate,
      usageLimit,
      onePerUser,
    } = req.body || {};

    if (typeof code !== 'string' || typeof title !== 'string' || !code.trim() || !title.trim()) {
      res.status(400).json({ error: 'Coupon code and title are required' });
      return;
    }
    const cleanCode = code.trim().toUpperCase();
    if (await db.findOne('coupons', { code: cleanCode })) {
      res.status(409).json({ error: 'Coupon code already exists' });
      return;
    }

    const coupon = await db.create('coupons', {
      code: cleanCode,
      title: title.trim(),
      description: String(description || title).trim(),
      category: ['welcome', 'diwali', 'newyear', 'weekend', 'student', 'seasonal'].includes(category)
        ? category
        : 'seasonal',
      discountType: discountType === 'fixed' ? 'fixed' : 'percentage',
      discountValue: Math.max(1, Number(discountValue) || 15),
      maxDiscount: Math.max(1, Number(maxDiscount) || 100),
      minBookingAmount: Math.max(0, Number(minBookingAmount) || 0),
      startDate: typeof startDate === 'string' && startDate ? startDate : new Date().toISOString().slice(0, 10),
      expiryDate: typeof expiryDate === 'string' && expiryDate ? expiryDate : '2027-12-31',
      usageLimit: Math.max(1, Number(usageLimit) || 500),
      usedCount: 0,
      onePerUser: onePerUser !== false,
      isActive: true,
    });
    res.status(201).json({ coupon });
  });

  app.patch('/api/admin/coupons/:id', requireAuth, requireRole('admin'), async (req, res) => {
    const { isActive } = req.body || {};
    const updated = await db.updateById('coupons', req.params.id, { isActive: Boolean(isActive) });
    if (!updated) {
      res.status(404).json({ error: 'Coupon not found' });
      return;
    }
    res.json({ coupon: updated });
  });

  app.delete('/api/admin/coupons/:id', requireAuth, requireRole('admin'), async (req, res) => {
    const ok = await db.deleteById('coupons', req.params.id);
    if (!ok) {
      res.status(404).json({ error: 'Coupon not found' });
      return;
    }
    res.json({ ok: true });
  });

  app.patch('/api/admin/reports/:id', requireAuth, requireRole('admin'), async (req, res) => {
    const { status, adminNotes } = req.body || {};
    if (!['open', 'reviewing', 'resolved', 'dismissed'].includes(status)) {
      res.status(400).json({ error: 'Invalid report status' });
      return;
    }
    const updated = await db.updateById('reports', req.params.id, {
      status,
      adminNotes: typeof adminNotes === 'string' ? adminNotes.trim().slice(0, 500) : '',
    });
    if (!updated) {
      res.status(404).json({ error: 'Report not found' });
      return;
    }
    res.json({ report: updated });
  });
}
