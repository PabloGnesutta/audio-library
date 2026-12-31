const { z } = require('zod');
const { objectId } = require('./common');

const bookmarkParams = z.object({ _id: objectId });
const fileParams = z.object({ fileId: objectId });

const createBookmark = z.object({
  file: objectId,
  time: z.number().nonnegative(),
  label: z.string(),
  content: z.string().nullish(),
});

const updateBookmark = z.object({
  label: z.string().nullish(),
  content: z.string().nullish(),
  time: z.number().nonnegative().optional(),
});

module.exports = { bookmarkParams, fileParams, createBookmark, updateBookmark };
