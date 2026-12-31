const express = require('express');
const router = express.Router();
const shareController = require('../controllers/share-controller');
const validate = require('../middleware/validate');
const schemas = require('../schema/share-schemas');

router.post('/', validate({ body: schemas.createShare }), shareController.createShare);
router.get('/outgoing', shareController.getOutgoingShares);
router.get('/incoming', shareController.getIncomingShares);
router.get('/folder/:shareId/files', validate({ params: schemas.sharedFolderParams }), shareController.getSharedFolderFiles);
router.delete('/:_id', validate({ params: schemas.shareParams }), shareController.revokeShare);

module.exports = router;
