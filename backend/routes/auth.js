const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { OAuth2Client } = require('google-auth-library');
const db = require('../config/db');
const { protect } = require('../middleware/auth');

// ============================================================================
// GEOBUZZ auth routes — hardened for the Flutter + React clients.
// Changes:
//  • Consistent validation and friendly error messages.
//  • Google Sign-In now verifies the Firebase/Google ID token server-side
//    instead of trusting an email address supplied by the client.
//  • Duplicate-email races return a clean 409 instead of a raw SQL error.
// ============================================================================

const generateToken = (id) => {
  const secret = process.env.JWT_SECRET || 'geobuzz_production_secret_key_2026_super_secure_jwt';
  return jwt.sign({ id }, secret, {
    expiresIn: process.env.JWT_EXPIRES_IN || '30d',
  });
};

const normalizeEmail = (value) => String(value || '').trim().toLowerCase();
const isValidEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

const publicUser = (user) => ({
  id: user.id,
  name: user.name,
  email: user.email,
  createdAt: user.created_at || user.createdAt,
});

// ---------------------------------------------------------------------------
// Google / Firebase ID token verification
//
// Firebase web + mobile clients issue Firebase ID tokens (issuer
// https://securetoken.google.com/<projectId>). Google's tokeninfo endpoint
// rejects those tokens ("invalid_token"), so verification is done locally
// against Google's published securetoken certificates, exactly like the
// Firebase Admin SDK does.
// ---------------------------------------------------------------------------
const FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'geobuzz-66a07';
const FIREBASE_ISSUER = `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`;
const FIREBASE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

const googleClient = new OAuth2Client();
let firebaseCerts = null;
let firebaseCertsExpireAt = 0;

async function downloadFirebaseCerts() {
  const response = await fetch(FIREBASE_CERTS_URL, {
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) {
    throw new Error('Could not fetch Google signing certificates');
  }
  firebaseCerts = await response.json();
  const maxAgeMatch = (response.headers.get('cache-control') || '').match(/max-age=(\d+)/);
  const ttlMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 60 * 60 * 1000;
  firebaseCertsExpireAt = Date.now() + Math.max(60 * 1000, ttlMs);
  return firebaseCerts;
}

async function getFirebaseCerts(forceRefresh = false) {
  if (!forceRefresh && firebaseCerts && Date.now() < firebaseCertsExpireAt) {
    return firebaseCerts;
  }
  try {
    return await downloadFirebaseCerts();
  } catch (error) {
    // Cold starts occasionally lose the very first outbound DNS/TLS attempt.
    // One quick retry keeps Google sign-in from failing on a transient blip.
    await new Promise((resolve) => setTimeout(resolve, 300));
    return downloadFirebaseCerts();
  }
}

/**
 * Verify a Firebase ID token and return the verified profile.
 * Throws an Error with a safe message when the token is not acceptable.
 */
async function verifyGoogleIdToken(idToken) {
  if (typeof idToken !== 'string' || idToken.split('.').length !== 3) {
    throw new Error('Malformed Google token');
  }

  // Optional hardening: pin extra accepted audiences (e.g. legacy OAuth client
  // ids) alongside the Firebase project id.
  const extraAudiences = (process.env.GOOGLE_CLIENT_IDS || '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
  const audiences = [FIREBASE_PROJECT_ID, ...extraAudiences];

  let ticket;
  try {
    ticket = await googleClient.verifySignedJwtWithCertsAsync(
      idToken,
      await getFirebaseCerts(),
      audiences,
      [FIREBASE_ISSUER]
    );
  } catch (error) {
    // Google may rotate signing keys; refresh once on an unknown key id.
    if (String(error.message || '').startsWith('No pem found')) {
      ticket = await googleClient.verifySignedJwtWithCertsAsync(
        idToken,
        await getFirebaseCerts(true),
        audiences,
        [FIREBASE_ISSUER]
      );
    } else {
      throw error;
    }
  }

  const payload = ticket.getPayload();
  const emailVerified =
    payload.email_verified === true || payload.email_verified === 'true';
  if (!payload.email || !emailVerified) {
    throw new Error('Google account email is not verified');
  }
  if (!payload.sub) {
    throw new Error('Google token has no subject');
  }
  const provider = payload.firebase && payload.firebase.sign_in_provider;
  if (provider && provider !== 'google.com') {
    throw new Error('Token was not issued by Google sign-in');
  }

  return {
    email: payload.email,
    email_verified: payload.email_verified,
    name: payload.name,
    sub: payload.user_id || payload.sub,
    aud: payload.aud,
  };
}

// @route   POST /api/auth/register
// @desc    Register new user
// @access  Public
router.post('/register', async (req, res) => {
  try {
    const name = String(req.body.name || '').trim();
    const email = normalizeEmail(req.body.email);
    const password = String(req.body.password || '');

    if (!name || !email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide your name, email and password.',
      });
    }
    if (name.length < 2) {
      return res.status(400).json({
        success: false,
        message: 'Please enter your full name.',
      });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a valid email address.',
      });
    }
    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 6 characters.',
      });
    }

    const existing = await db.query('SELECT id FROM users WHERE email = $1', [email]);
    if (existing.rows.length > 0) {
      return res.status(409).json({
        success: false,
        message: 'An account already exists with this email. Try signing in instead.',
      });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const result = await db.query(
      'INSERT INTO users (name, email, password) VALUES ($1, $2, $3) RETURNING id, name, email, created_at',
      [name, email, hashedPassword]
    );

    const user = result.rows[0];
    const token = generateToken(user.id);

    res.status(201).json({
      success: true,
      token,
      user: publicUser(user),
    });
  } catch (error) {
    console.error('Register error:', error);
    if (error.code === '23505') {
      return res.status(409).json({
        success: false,
        message: 'An account already exists with this email. Try signing in instead.',
      });
    }
    res.status(500).json({
      success: false,
      message: 'We could not create your account right now. Please try again.',
    });
  }
});

// @route   POST /api/auth/login
// @desc    Login user
// @access  Public
router.post('/login', async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const password = String(req.body.password || '');

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please enter your email and password.',
      });
    }

    const result = await db.query('SELECT * FROM users WHERE email = $1', [email]);
    if (result.rows.length === 0) {
      return res.status(401).json({
        success: false,
        message: 'Incorrect email or password.',
      });
    }

    const user = result.rows[0];
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Incorrect email or password.',
      });
    }

    const token = generateToken(user.id);

    res.json({
      success: true,
      token,
      user: publicUser(user),
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({
      success: false,
      message: 'We could not sign you in right now. Please try again.',
    });
  }
});

// @route   POST /api/auth/google
// @desc    Authenticate or register a user via a verified Google ID token
// @access  Public
router.post('/google', async (req, res) => {
  try {
    const { idToken } = req.body;

    if (!idToken || typeof idToken !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'Google sign-in token is missing. Please try again.',
      });
    }

    let profile;
    try {
      profile = await verifyGoogleIdToken(idToken);
    } catch (verifyError) {
      console.error('Google token verification failed:', verifyError.message);
      return res.status(401).json({
        success: false,
        message: 'Google sign-in could not be verified. Please try again.',
      });
    }

    const email = normalizeEmail(profile.email);
    const displayName =
      String(profile.name || req.body.name || '').trim() || email.split('@')[0];
    const googleId = profile.sub || req.body.googleId || null;

    let result = await db.query('SELECT * FROM users WHERE email = $1', [email]);
    let user;

    if (result.rows.length === 0) {
      const salt = await bcrypt.genSalt(10);
      const generatedPass = await bcrypt.hash(
        `google_auth_${email}_${googleId || 'auth'}_${Date.now()}`,
        salt
      );

      try {
        const insertResult = await db.query(
          'INSERT INTO users (name, email, password) VALUES ($1, $2, $3) RETURNING id, name, email, created_at',
          [displayName, email, generatedPass]
        );
        user = insertResult.rows[0];
      } catch (insertError) {
        // A simultaneous sign-in may have created the account first.
        if (insertError.code !== '23505') throw insertError;
        const retry = await db.query('SELECT * FROM users WHERE email = $1', [email]);
        user = retry.rows[0];
      }
    } else {
      user = result.rows[0];
    }

    const token = generateToken(user.id);

    res.json({
      success: true,
      token,
      user: publicUser(user),
    });
  } catch (error) {
    console.error('Google auth error:', error);
    res.status(500).json({
      success: false,
      message: 'We could not complete Google sign-in right now. Please try again.',
    });
  }
});

// @route   GET /api/auth/me
// @desc    Get current user profile
// @access  Private
router.get('/me', protect, async (req, res) => {
  try {
    res.json({
      success: true,
      data: req.user,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'We could not load your profile.',
    });
  }
});

module.exports = router;
