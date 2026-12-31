const express = require('express');
const router = express.Router();
const bookmarkController = require('../controllers/bookmark-controller');
const validate = require('../middleware/validate');
const schemas = require('../schema/bookmark-schemas');
const { search } = require('../schema/common');

router.post('/', validate({ body: schemas.createBookmark }), bookmarkController.createBookmark);
router.patch('/:_id', validate({ params: schemas.bookmarkParams, body: schemas.updateBookmark }), bookmarkController.updateBookmark);
router.delete('/:_id', validate({ params: schemas.bookmarkParams }), bookmarkController.deleteBookmark);
router.get('/for-file/:fileId', validate({ params: schemas.fileParams }), bookmarkController.getBookmarksForFile);
router.get('/search', validate({ query: search }), bookmarkController.searchBookmarks);

module.exports = router;