const { z } = require('zod');
const { objectId, folderId } = require('./common');

const shareParams = z.object({ _id: objectId });
const sharedFolderParams = z.object({ shareId: objectId });

const recipient = {
  recipientEmail: z.string(),
  expiresAt: z
    .union([z.string(), z.number()], 'must be a valid date')
    .refine((value) => !Number.isNaN(new Date(value).getTime()), 'must be a valid date')
    .nullish(),
};

// resourceType defaults to 'file' (see share-controller)
const createShare = z.discriminatedUnion(
  'resourceType',
  [
    z.object({ ...recipient, resourceType: z.literal('file').optional(), fileId: objectId }),
    z.object({ ...recipient, resourceType: z.literal('folder'), folderId }),
  ],
  { error: (issue) => (issue.code === 'invalid_union' ? "must be 'file' or 'folder'" : undefined) }
);

module.exports = { shareParams, sharedFolderParams, createShare };
