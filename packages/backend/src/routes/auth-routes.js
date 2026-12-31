const express = require('express');
const router = express.Router();

const authController = require('../controllers/auth-controller');
const {
  loginLimiter,
  signUpLimiter,
  verifyEmailLimiter,
  sessionLimiter,
} = require('../middleware/rate-limiters');

if (process.env.SIGNUP_FLAG === 'enabled') {
  router.post('/user', signUpLimiter, authController.signUp);
  console.log('* - signup enabled');
} else console.log(' - signup disabled');

router.post('/confirmar-email', verifyEmailLimiter, authController.verifyEmail);
router.post('/sesion', loginLimiter, authController.login);
router.get('/sesion', sessionLimiter, authController.verifySession);
router.post('/refresh-access-token', sessionLimiter, authController.refreshAccessToken);

module.exports = router;
