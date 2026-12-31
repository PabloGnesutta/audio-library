const config = require('../config');
const AuthService = require('../service/AuthService');
const ErrorFactory = require('../factory/ErrorFactory');
const UserHelper = require('../helper/UserHelper');
const BusinessError = require('../exception/BusinessError');

// Only validateToken's rejections carry a status. Anything else (a token of
// the wrong kind, a database error) must still end in a response: throwing
// here would be an unhandled rejection, which takes the whole process down.
function denyAccess(res, error) {
  if (error.status) return res.status(error.status).json(error.message);
  console.log(error);
  res.status(500).json("Error while checking permissions");
}

exports.signUp =
  (req, res, next) => {
    console.log('signUp', req.body.email);
    AuthService.signUp(req.body)
      .then(() => {
        res.json({
          msg: "Account created, waiting for email verification"
        });
      })
      .catch(_err => {
        next(ErrorFactory.create(_err, "Error while creating account"));
      });
  };

exports.verifyEmail =
  (req, res, next) => {
    console.log('verifyEmail');
    AuthService.verifyEmail(req.body.token)
      .then(email => {
        res.json({ email });
      })
      .catch(_err => {
        next(ErrorFactory.create(_err, "Error while verifying email address"));
      });
  };

exports.login =
  (req, res, next) => {
    console.log('login', req.body.email);
    AuthService.login(req.body)
      .then(clientData => {
        res.json(clientData);
      })
      .catch(_err => {
        next(ErrorFactory.create(_err, "Error while logging in"));
      });
  };

exports.authorizationMiddleware =
  (req, res, next) => {
    console.log('authorizationMiddleware');
    const bearerHeader = req.headers.authorization;
    if (!bearerHeader) {
      return res.status(403).json("Permission denied");
    }

    const token = bearerHeader.split(" ")[1];
    AuthService.validateToken(token)
      .then(decoded => {
        return UserHelper.getUserById(decoded.data.userId);
      })
      .then(user => {
        if (!user) return res.status(403).json("Permission denied");
        req.user = user;
        next();
      })
      .catch(_err => {
        denyAccess(res, _err);
      });
  };

exports.verifySession =
  async (req, res, next) => {
    console.log('verifySession');
    const bearerHeader = req.headers.authorization;
    if (!bearerHeader) return res.status(403).json("Permission denied");

    try {
      const accessToken = bearerHeader.split(" ")[1];
      if (!accessToken) return res.status(403).json("Permission denied");

      const decoded = await AuthService.validateToken(accessToken);
      const user = await UserHelper.getUserById(decoded.data.userId);
      if (!user) return res.status(403).json("Permission denied");

      const clientData = UserHelper.sessionData(user);
      res.json(clientData);
    } catch (_err) {
      next(_err);
      // next(ErrorFactory.create(_err, "Error while logging in"));
    }
  };

exports.refreshAccessToken =
  (req, res) => {
    console.log('refreshAccessToken');
    const bearerHeader = req.headers.authorization;
    if (!bearerHeader) return res.status(403).json("Permission denied");

    const refreshToken = bearerHeader.split(" ")[1];
    AuthService.validateToken(refreshToken)
      .then(decoded => {
        return UserHelper.getUserById(decoded.userId);
      })
      .then(user => {
        if (!user) return res.status(403).json("Permission denied");
        const newAccessToken = AuthService.createAccessToken(user, config.accessTokenExpiration);
        return res.json(newAccessToken);
      })
      .catch(_err => {
        denyAccess(res, _err);
      });
  };