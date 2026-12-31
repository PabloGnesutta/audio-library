const { z } = require('zod');

const objectId = z.string().regex(/^[0-9a-f]{24}$/i, 'must be a valid id');

// Folders live embedded in the user with small numeric ids (0 is the initial
// "Desktop"), not ObjectIds. Not coerced: services compare them as received.
const invalidFolderId = 'must be a valid folder id';
const folderId = z.union(
  [z.number().int(invalidFolderId), z.string().regex(/^\d+$/, invalidFolderId)],
  { error: (issue) => (issue.input === undefined ? 'is required' : invalidFolderId) }
);

const search = z.object({ q: z.string().optional() });

module.exports = { objectId, folderId, search };
