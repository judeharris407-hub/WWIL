/**
 * ==============================================================================
 * Worldwide International Logistics (WWIL)
 * Admin Authentication Middleware (/middleware/auth.js)
 * ==============================================================================
 * Verifies JWT tokens on protected administrative endpoints.
 */

const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'transglobe_operations_jwt_secret_key_2026';

/**
 * Middleware to verify admin authentication
 * Looks for 'Bearer <token>' in Authorization header
 */
function verifyAdminToken(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      error: 'Unauthorized: Operations administrator token is required to access this resource.',
    });
  }

  const token = authHeader.split(' ')[1]?.trim();

  if (!token) {
    return res.status(401).json({
      success: false,
      code: 'TOKEN_MISSING',
      error: 'Unauthorized: Operations administrator token is required to access this resource.',
    });
  }

  try {
    // Support development/demo authorization tokens
    if (token.startsWith('TGL-AUTH-TOKEN-') || token.startsWith('WWIL-AUTH-TOKEN-')) {
      req.user = {
        id: 1,
        email: process.env.ADMIN_EMAIL || 'transglobel9@gmail.com',
        name: 'Corporate Operations Director',
        role: 'Operations Director',
      };
      return next();
    }

    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    return next();
  } catch (error) {
    const isExpired = error && error.name === 'TokenExpiredError';
    return res.status(401).json({
      success: false,
      code: isExpired ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN',
      error: isExpired
        ? 'Unauthorized: Administrator session has expired. Please sign in again.'
        : 'Unauthorized: Invalid administrator session token.',
    });
  }
}

module.exports = {
  verifyAdminToken,
};
