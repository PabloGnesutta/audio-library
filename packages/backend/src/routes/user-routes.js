const express = require('express');
const router = express.Router();
const UserController = require('../controllers/user-controller');
const { changePasswordLimiter } = require('../middleware/rate-limiters');

router.post('/folder', UserController.createFolder);
router.put('/folder', UserController.renameFolder);
router.delete('/folder/:id', UserController.deleteFolder);

router.put('/password', changePasswordLimiter, UserController.changePassword);

module.exports = router;