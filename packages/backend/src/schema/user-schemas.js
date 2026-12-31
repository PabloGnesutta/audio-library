const { z } = require('zod');
const { folderId } = require('./common');

const createFolder = z.object({ name: z.string().min(1, 'is required') });

const renameFolder = z.object({ id: folderId, newName: z.string() });

const folderParams = z.object({ id: folderId });

// Minimum length is enforced by AuthService.changePassword
const changePassword = z.object({
  currentPassword: z.string(),
  newPassword: z.string(),
});

module.exports = { createFolder, renameFolder, folderParams, changePassword };
