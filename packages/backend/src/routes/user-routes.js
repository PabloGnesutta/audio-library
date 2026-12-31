const express = require('express');
const router = express.Router();
const UserController = require('../controllers/user-controller');
const { changePasswordLimiter } = require('../middleware/rate-limiters');
const validate = require('../middleware/validate');
const schemas = require('../schema/user-schemas');

router.post('/folder', validate({ body: schemas.createFolder }), UserController.createFolder);
router.put('/folder', validate({ body: schemas.renameFolder }), UserController.renameFolder);
router.delete('/folder/:id', validate({ params: schemas.folderParams }), UserController.deleteFolder);

router.put('/password', changePasswordLimiter, validate({ body: schemas.changePassword }), UserController.changePassword);

module.exports = router;