jest.mock('../../src/service/AuthService');
jest.mock('../../src/service/BookmarkService');
jest.mock('../../src/service/FileService');
jest.mock('../../src/service/ShareService');
jest.mock('../../src/service/UserService');

process.env.SIGNUP_FLAG = 'enabled';

const express = require('express');
const AuthService = require('../../src/service/AuthService');
const BookmarkService = require('../../src/service/BookmarkService');
const FileService = require('../../src/service/FileService');
const ShareService = require('../../src/service/ShareService');
const UserService = require('../../src/service/UserService');
const { erorHandler } = require('../../src/controllers/error-controller');

const ID = '64f0c2a1b7e4d91234567890';
const user = { _id: 'user-1', email: 'me@mail.com', folders: [] };

let server;
let baseUrl;
let logged;

beforeAll((done) => {
  const app = express();
  app.use(express.json());
  app.use('/api/auth', require('../../src/routes/auth-routes'));
  app.use((req, _res, next) => { req.user = user; next(); });
  app.use('/api/user', require('../../src/routes/user-routes'));
  app.use('/api/file', require('../../src/routes/file-routes'));
  app.use('/api/bookmark', require('../../src/routes/bookmark-routes'));
  app.use('/api/share', require('../../src/routes/share-routes'));
  app.use(erorHandler);
  server = app.listen(0, () => {
    baseUrl = `http://127.0.0.1:${server.address().port}/api`;
    done();
  });
});

afterAll(() => new Promise((resolve) => server.close(resolve)));

beforeEach(() => {
  jest.resetAllMocks();
  logged = '';
  jest.spyOn(console, 'log').mockImplementation((...args) => {
    logged += require('util').inspect(args, { depth: null });
  });
});

afterEach(() => console.log.mockRestore());

async function request(method, path, body) {
  const res = await fetch(baseUrl + path, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
  return { status: res.status, data: await res.json() };
}

describe('invalid requests get a 400 with a readable string, before any service runs', () => {
  test.each([
    ['POST', '/auth/sesion', { email: { $ne: null }, password: 'x' }, 'Invalid request: email must be of type string'],
    ['POST', '/auth/sesion', undefined, 'Invalid request: email is required'],
    ['POST', '/auth/sesion', [], 'Invalid request: body must be of type object'],
    ['POST', '/auth/user', { email: 'a@b.com' }, 'Invalid request: password is required'],
    ['POST', '/auth/confirmar-email', { token: { $ne: null } }, 'Invalid request: token must be of type string'],
    ['POST', '/user/folder', { name: '' }, 'Invalid request: name is required'],
    ['PUT', '/user/folder', { id: { $ne: null }, newName: 'x' }, 'Invalid request: id must be a valid folder id'],
    ['DELETE', '/user/folder/abc', undefined, 'Invalid request: id must be a valid folder id'],
    ['PUT', '/user/password', { currentPassword: 'x' }, 'Invalid request: newPassword is required'],
    ['POST', '/file/abc/url', { folderId: 1 }, 'Invalid request: _id must be a valid id'],
    ['GET', '/file/folder/abc', undefined, 'Invalid request: folderId must be a valid folder id'],
    ['GET', '/file/search?q=a&q=b', undefined, 'Invalid request: q must be of type string'],
    ['POST', '/file/upload-urls', {}, 'Invalid request: files is required'],
    ['POST', '/file/confirm', { key: { $ne: null } }, 'Invalid request: key must be of type string'],
    ['PUT', '/file', { _id: ID, param: 'owner', value: 'x' }, 'Invalid request: param is not an editable field'],
    ['DELETE', '/file/abc', undefined, 'Invalid request: _id must be a valid id'],
    ['PUT', '/file/multiple-files', { fileIdsList: [ID, 'abc'], param: 'completed', value: true }, 'Invalid request: fileIdsList.1 must be a valid id'],
    ['PUT', '/file/multiple-files/tags', { fileIdsList: [ID] }, 'Invalid request: tags is required'],
    ['PUT', '/file/multiple-files/tags/remove', { fileIdsList: [{ $ne: null }], tags: ['x'] }, 'Invalid request: fileIdsList.0 must be of type string'],
    ['PUT', '/file/metadata', { _id: ID, param: 'currentTime', value: '1' }, 'Invalid request: value must be of type number'],
    ['PUT', '/file/metadata', { _id: ID, param: 'currentTime', value: -1 }, 'Invalid request: value must be at least 0'],
    ['PUT', '/file/multiple-files', { fileIdsList: [ID], param: 'folderId', value: 1.5 }, 'Invalid request: value must be a valid folder id'],
    ['POST', '/bookmark', { label: 'x', time: 1 }, 'Invalid request: file is required'],
    ['PATCH', '/bookmark/abc', { label: 'x' }, 'Invalid request: _id must be a valid id'],
    ['DELETE', '/bookmark/abc', undefined, 'Invalid request: _id must be a valid id'],
    ['GET', '/bookmark/for-file/abc', undefined, 'Invalid request: fileId must be a valid id'],
    ['GET', '/bookmark/search?q=a&q=b', undefined, 'Invalid request: q must be of type string'],
    ['POST', '/share', { resourceType: 'x' }, "Invalid request: resourceType must be 'file' or 'folder'"],
    ['DELETE', '/share/abc', undefined, 'Invalid request: _id must be a valid id'],
    ['GET', '/share/folder/abc/files', undefined, 'Invalid request: shareId must be a valid id'],
  ])('%s %s %j', async (method, path, body, message) => {
    expect(await request(method, path, body)).toEqual({ status: 400, data: message });

    for (const service of [AuthService, BookmarkService, FileService, ShareService, UserService]) {
      for (const name of Object.getOwnPropertyNames(service)) {
        if (jest.isMockFunction(service[name])) expect(service[name]).not.toHaveBeenCalled();
      }
    }
  });
});

test('neither the response nor the logs contain the rejected values', async () => {
  const { data } = await request('POST', '/auth/sesion', { email: 'me@mail.com', password: ['hunter2'] });

  expect(data).toBe('Invalid request: password must be of type string');
  expect(logged).not.toContain('hunter2');
});

test('malformed JSON is a clean 400 that never leaks the raw body', async () => {
  const { status, data } = await request('POST', '/auth/sesion', '{"password":"hunter2",}');

  expect(status).toBe(400);
  expect(data).toBe('Invalid JSON in request body');
  expect(logged).not.toContain('hunter2');
});

describe('valid requests reach the services', () => {
  test('login', async () => {
    AuthService.login.mockResolvedValue({ accessToken: 't' });
    const credentials = { email: 'me@mail.com', password: 'x' };

    expect(await request('POST', '/auth/sesion', credentials)).toEqual({ status: 200, data: { accessToken: 't' } });
    expect(AuthService.login).toHaveBeenCalledWith(credentials);
  });

  test('unknown keys never reach the service', async () => {
    BookmarkService.updateBookmark.mockResolvedValue({ _id: ID });

    const { status } = await request('PATCH', `/bookmark/${ID}`, { label: 'x', content: '', owner: 'someone' });

    expect(status).toBe(200);
    expect(BookmarkService.updateBookmark).toHaveBeenCalledWith(user, ID, { label: 'x', content: '' });
  });

  test('a shared file url (null folderId) and a request with no body at all', async () => {
    FileService.getFileUrl.mockResolvedValue({ url: 'https://signed' });

    expect((await request('POST', `/file/${ID}/url`, { folderId: null })).status).toBe(200);
    expect(FileService.markLastFileSeen).toHaveBeenLastCalledWith(user, ID, null);
    expect((await request('POST', `/file/${ID}/url`)).status).toBe(200);
  });

  test('folder 0 and search', async () => {
    FileService.getUserFilesByFolderId.mockResolvedValue([]);
    FileService.searchFiles.mockResolvedValue([]);

    expect((await request('GET', '/file/folder/0')).status).toBe(200);
    expect(FileService.getUserFilesByFolderId).toHaveBeenCalledWith(user, '0');
    expect((await request('GET', '/file/search?q=a%20b')).status).toBe(200);
    expect(FileService.searchFiles).toHaveBeenCalledWith(user, 'a b');
  });

  test('tagging and untagging multiple files are separate routes', async () => {
    const body = { fileIdsList: [ID], tags: ['x'] };
    FileService.addTagsToMultipleFiles.mockResolvedValue(user);
    FileService.removeTagsFromMultipleFiles.mockResolvedValue(user);
    FileService.getUserFiles.mockResolvedValue([]);

    const { status, data } = await request('PUT', '/file/multiple-files/tags/remove', body);

    expect(status).toBe(200);
    expect(data).toMatchObject({ folders: [], files: [] });
    expect(FileService.removeTagsFromMultipleFiles).toHaveBeenCalledWith(user, body);
    expect(FileService.addTagsToMultipleFiles).not.toHaveBeenCalled();

    expect((await request('PUT', '/file/multiple-files/tags', body)).status).toBe(200);
    expect(FileService.addTagsToMultipleFiles).toHaveBeenCalledWith(user, body);
  });

  test('changePassword and shareFolder', async () => {
    AuthService.changePassword.mockResolvedValue({ success: true });
    ShareService.shareFolder.mockResolvedValue({ _id: ID });

    expect((await request('PUT', '/user/password', { currentPassword: 'a', newPassword: 'b' })).status).toBe(200);
    expect(AuthService.changePassword).toHaveBeenCalledWith(user, 'a', 'b');

    const body = { resourceType: 'folder', folderId: 0, recipientEmail: 'you@mail.com' };
    expect((await request('POST', '/share', body)).status).toBe(200);
    expect(ShareService.shareFolder).toHaveBeenCalledWith(user, body);
  });
});
