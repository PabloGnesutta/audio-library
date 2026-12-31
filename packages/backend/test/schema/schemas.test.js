const auth = require('../../src/schema/auth-schemas');
const user = require('../../src/schema/user-schemas');
const file = require('../../src/schema/file-schemas');
const bookmark = require('../../src/schema/bookmark-schemas');
const share = require('../../src/schema/share-schemas');

const ID = '64f0c2a1b7e4d91234567890';
const ID_2 = '64f0c2a1b7e4d91234567891';

// What the frontend's controllers really send. Each one must come out of its
// schema untouched: a rejected or stripped key here breaks the client.
describe('payloads sent by the frontend are accepted unchanged', () => {
  test.each([
    ['login', auth.login, { email: 'me@mail.com', password: 'x' }],
    ['signUp (no name)', auth.signUp, { email: 'me@mail.com', password: 'short' }],
    ['signUp with name', auth.signUp, { email: 'me@mail.com', password: 'short', name: 'Me' }],
    ['verifyEmail', auth.verifyEmail, { token: 'abc123' }],

    ['createFolder', user.createFolder, { name: 'Lectures' }],
    ['renameFolder on the initial folder', user.renameFolder, { id: 0, newName: 'Desk' }],
    ['changePassword', user.changePassword, { currentPassword: 'old', newPassword: 'new-password' }],

    ['getFileUrl', file.getFileUrl, { folderId: 0 }],
    ['getFileUrl for a shared file', file.getFileUrl, { folderId: null }],
    ['getFileUrl without folderId', file.getFileUrl, {}],
    ['getUploadUrls', file.getUploadUrls, { files: [{ fileName: 'a (1).mp3', fileType: 'audio/mpeg', fileSize: 1234 }] }],
    ['confirmUpload', file.confirmUpload, { key: 'audio-library/me@mail.com/a.mp3__ts--1-0', folderId: 2, duration: 61.35, fileName: 'a.mp3', fileType: 'audio/mpeg', fileSize: 1234 }],
    ['confirmUpload with unknown duration', file.confirmUpload, { key: 'k', folderId: 0, duration: null, fileName: 'a.mp3', fileType: 'audio/mpeg', fileSize: 1 }],
    ['updateFile folderId', file.updateFile, { _id: ID, param: 'folderId', value: 0 }],
    ['updateFile tags', file.updateFile, { _id: ID, param: 'tags', value: ['a', 'b c'] }],
    ['updateFile tags cleared', file.updateFile, { _id: ID, param: 'tags', value: [] }],
    ['updateFile completed', file.updateFile, { _id: ID, param: 'completed', value: true }],
    ['updateMultipleFiles move', file.updateMultipleFiles, { fileIdsList: [ID, ID_2], param: 'folderId', value: 3 }],
    ['updateMultipleFiles completed', file.updateMultipleFiles, { fileIdsList: [ID], param: 'completed', value: true }],
    ['tagMultipleFiles', file.tagMultipleFiles, { fileIdsList: [ID, ID_2], tags: ['podcast'] }],
    ['tagMultipleFiles without tags', file.tagMultipleFiles, { fileIdsList: [ID], tags: [] }],
    ['updateFileMetadata', file.updateFileMetadata, { _id: ID, param: 'currentTime', value: 42 }],

    ['createBookmark', bookmark.createBookmark, { time: 0, label: 'Bookmark 1', content: '', file: ID }],
    ['updateBookmark', bookmark.updateBookmark, { label: 'x', content: '' }],
    ['updateBookmark with a legacy null label', bookmark.updateBookmark, { label: null, content: 'note' }],

    ['share file', share.createShare, { resourceType: 'file', fileId: ID, recipientEmail: 'you@mail.com' }],
    ['share without resourceType', share.createShare, { fileId: ID, recipientEmail: 'you@mail.com' }],
    ['share folder', share.createShare, { resourceType: 'folder', folderId: 0, recipientEmail: 'you@mail.com' }],
    ['share with expiration', share.createShare, { resourceType: 'folder', folderId: 1, recipientEmail: 'you@mail.com', expiresAt: '2027-01-01T00:00:00.000Z' }],
  ])('%s', (_name, schema, payload) => {
    expect(schema.parse(payload)).toEqual(payload);
  });
});

describe('invalid payloads are rejected', () => {
  test.each([
    ['login with an operator as email', auth.login, { email: { $ne: null }, password: 'x' }],
    ['login with an operator as password', auth.login, { email: 'me@mail.com', password: { $ne: null } }],
    ['login without password', auth.login, { email: 'me@mail.com' }],
    ['verifyEmail with an operator', auth.verifyEmail, { token: { $exists: true } }],
    ['createFolder with an object name', user.createFolder, { name: {} }],
    ['createFolder with an empty name', user.createFolder, { name: '' }],
    ['changePassword with an array', user.changePassword, { currentPassword: 'a', newPassword: ['12345678'] }],
    ['folder id operator', file.folderParams, { folderId: '$ne' }],
    ['file id that is not an ObjectId', file.fileParams, { _id: 'abc' }],
    ['updateFile with an operator as _id', file.updateFile, { _id: { $ne: null }, param: 'completed', value: true }],
    ['updateFile on a protected field', file.updateFile, { _id: ID, param: 'owner', value: ID_2 }],
    ['updateFile with the wrong value type', file.updateFile, { _id: ID, param: 'tags', value: 'a' }],
    ['updateFile with an operator as folderId', file.updateFile, { _id: ID, param: 'folderId', value: { $gt: 0 } }],
    ['updateMultipleFiles with an operator in the list', file.updateMultipleFiles, { fileIdsList: [{ $ne: null }], param: 'completed', value: true }],
    ['tagMultipleFiles with non-string tags', file.tagMultipleFiles, { fileIdsList: [ID], tags: [{ $gt: '' }] }],
    ['updateFileMetadata on another key', file.updateFileMetadata, { _id: ID, param: '__proto__', value: 1 }],
    ['createBookmark with an operator as file', bookmark.createBookmark, { time: 1, label: 'x', file: { $ne: null } }],
    ['share with an unknown resourceType', share.createShare, { resourceType: 'user', recipientEmail: 'a@b.com' }],
    ['share with an operator as fileId', share.createShare, { resourceType: 'file', fileId: { $ne: null }, recipientEmail: 'a@b.com' }],
    ['share with an invalid expiration', share.createShare, { fileId: ID, recipientEmail: 'a@b.com', expiresAt: 'soon' }],
  ])('%s', (_name, schema, payload) => {
    expect(schema.safeParse(payload).success).toBe(false);
  });
});

test('unknown keys are stripped, not rejected', () => {
  expect(auth.signUp.parse({ email: 'a@b.com', password: 'x', emailVerified: true }))
    .toEqual({ email: 'a@b.com', password: 'x' });
  expect(bookmark.updateBookmark.parse({ label: 'x', owner: ID, $set: { owner: ID } }))
    .toEqual({ label: 'x' });
});
