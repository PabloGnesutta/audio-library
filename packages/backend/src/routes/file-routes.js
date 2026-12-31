const express = require('express');
const router = express.Router();
const fileController = require('../controllers/file-controller');
const validate = require('../middleware/validate');
const schemas = require('../schema/file-schemas');
const { search } = require('../schema/common');

router.post('/:_id/url', validate({ params: schemas.fileParams, body: schemas.getFileUrl }), fileController.getFileUrl);
router.get('/folder/:folderId', validate({ params: schemas.folderParams }), fileController.getFilesForFolder);
router.get('/search', validate({ query: search }), fileController.searchFiles);
router.post('/upload-urls', validate({ body: schemas.getUploadUrls }), fileController.getUploadUrls);
router.post('/confirm', validate({ body: schemas.confirmUpload }), fileController.confirmUpload);
router.put('/', validate({ body: schemas.updateFile }), fileController.updateFile); //should be /:id

router.delete('/:_id', validate({ params: schemas.fileParams }), fileController.deleteFile);
router.put('/multiple-files', validate({ body: schemas.updateMultipleFiles }), fileController.updateMultipleFiles);
router.put('/multiple-files/tags', validate({ body: schemas.tagMultipleFiles }), fileController.addTagsToMultipleFiles);
router.put('/multiple-files/tags/remove', validate({ body: schemas.tagMultipleFiles }), fileController.removeTagsFromMultipleFiles);
router.put('/metadata', validate({ body: schemas.updateFileMetadata }), fileController.updateFileMetadata); //should be /:id

module.exports = router;