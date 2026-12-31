const { rateLimit, ipKeyGenerator } = require('express-rate-limit');

const MINUTE = 60 * 1000;

// Counts live in this process' memory: they reset on restart, and running
// several instances would multiply every limit unless a shared store is added.
function createLimiter(options) {
  return rateLimit({
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    // Same body shape as error-controller's handler: a JSON string.
    handler: (req, res) => {
      res.status(429).json('Too many attempts, please try again later');
    },
    ...options,
  });
}

// Only failed logins count, so people sharing an IP don't use up each
// other's attempts just by logging in.
exports.loginLimiter = createLimiter({
  windowMs: 15 * MINUTE,
  limit: 10,
  skipSuccessfulRequests: true,
});

// Every signup that succeeds sends a mail, so those must count too.
exports.signUpLimiter = createLimiter({
  windowMs: 60 * MINUTE,
  limit: 5,
});

exports.verifyEmailLimiter = createLimiter({
  windowMs: 15 * MINUTE,
  limit: 20,
});

// Session checks and token refreshes are fired by the app itself, and the
// frontend logs the user out if they fail: this is only a cap on abuse.
exports.sessionLimiter = createLimiter({
  windowMs: 15 * MINUTE,
  limit: 1000,
});

// Goes after authorizationMiddleware. Keyed by user rather than by IP, so
// someone guessing the password with a stolen token can't just change IPs.
exports.changePasswordLimiter = createLimiter({
  windowMs: 15 * MINUTE,
  limit: 10,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => (req.user ? `user:${req.user._id}` : ipKeyGenerator(req.ip)),
});
