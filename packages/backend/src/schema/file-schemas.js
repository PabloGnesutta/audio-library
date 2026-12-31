const { z } = require('zod');
const { objectId, folderId } = require('./common');

const fileParams = z.object({ _id: objectId });
const folderParams = z.object({ folderId });

// folderId is null when the file was shared by someone else
const getFileUrl = z.object({ folderId: folderId.nullish() });

// The maximum number and size of files are enforced by FileService
const getUploadUrls = z.object({
  files: z.array(
    z.object({
      fileName: z.string(),
      fileType: z.string(),
      fileSize: z.number().nonnegative(),
    })
  ),
});

const confirmUpload = z.object({
  key: z.string(),
  folderId: folderId.nullish(),
  // the browser reports NaN (null in JSON) when it can't tell the duration
  duration: z.number().nonnegative().nullish(),
  fileName: z.string(),
  fileType: z.string(),
  fileSize: z.number().nonnegative(),
});

const fileIdsList = z.array(objectId);
const tags = z.array(z.string());

// { param, value } updates: the type of value depends on param. Keep in sync
// with FileService's EDITABLE_FILE_PARAMS.
const paramUpdate = (shape) =>
  z.discriminatedUnion(
    'param',
    [
      z.object({ ...shape, param: z.literal('folderId'), value: folderId }),
      z.object({ ...shape, param: z.literal('tags'), value: tags }),
      z.object({ ...shape, param: z.literal('completed'), value: z.boolean() }),
    ],
    { error: (issue) => (issue.code === 'invalid_union' ? 'is not an editable field' : undefined) }
  );

const updateFile = paramUpdate({ _id: objectId });
const updateMultipleFiles = paramUpdate({ fileIdsList });

const tagMultipleFiles = z.object({ fileIdsList, tags });

const updateFileMetadata = z.object({
  _id: objectId,
  param: z.literal('currentTime', 'is not an editable field'),
  value: z.number().nonnegative(),
});

module.exports = {
  fileParams,
  folderParams,
  getFileUrl,
  getUploadUrls,
  confirmUpload,
  updateFile,
  updateMultipleFiles,
  tagMultipleFiles,
  updateFileMetadata,
};
