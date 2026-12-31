const express = require('express');
const router = express.Router();

const authController = require('../controllers/auth-controller');
const {
  loginLimiter,
  signUpLimiter,
  verifyEmailLimiter,
  sessionLimiter,
} = require('../middleware/rate-limiters');
const validate = require('../middleware/validate');
const schemas = require('../schema/auth-schemas');

if (process.env.SIGNUP_FLAG === 'enabled') {
  router.post('/user', signUpLimiter, validate({ body: schemas.signUp }), authController.signUp);
  console.log('* - signup enabled');
} else console.log(' - signup disabled');

router.post('/confirmar-email', verifyEmailLimiter, validate({ body: schemas.verifyEmail }), authController.verifyEmail);
router.post('/sesion', loginLimiter, validate({ body: schemas.login }), authController.login);
router.get('/sesion', sessionLimiter, authController.verifySession);
router.post('/refresh-access-token', sessionLimiter, authController.refreshAccessToken);

module.exports = router;
