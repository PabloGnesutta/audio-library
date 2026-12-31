jest.mock('../../src/service/AuthService');
jest.mock('../../src/service/UserService');
jest.mock('../../src/helper/UserHelper');

const express = require('express');

let server;
let AuthService;
let UserHelper;

// Real routes on a real server, only the services are mocked. Modules are
// reloaded every time because the counters live in the limiters' module.
async function startServer({ trustProxy } = {}) {
  jest.resetModules();
  process.env.SIGNUP_FLAG = 'enabled';
  AuthService = require('../../src/service/AuthService');
  UserHelper = require('../../src/helper/UserHelper');
  const { authorizationMiddleware } = require('../../src/controllers/auth-controller');
  const { erorHandler } = require('../../src/controllers/error-controller');
  const { parseTrustProxy } = require('../../src/helper/TrustProxyHelper');

  const app = express();
  app.set('trust proxy', parseTrustProxy(trustProxy));
  app.use(express.json());
  app.use('/api/auth', require('../../src/routes/auth-routes'));
  app.use('/api/user', authorizationMiddleware, require('../../src/routes/user-routes'));
  app.use(erorHandler);
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve);
  });
}

// Enough to pass the validation of every route used here
const validBody = {
  email: 'a@b.com',
  password: 'secret',
  token: 'email-token',
  currentPassword: 'secret',
  newPassword: 'new-secret',
};

function request(method, path, { ip, token, body = validBody } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (ip) headers['X-Forwarded-For'] = ip;
  if (token) headers.Authorization = `Bearer ${token}`;
  return fetch(`http://127.0.0.1:${server.address().port}${path}`, {
    method,
    headers,
    body: method === 'GET' ? undefined : JSON.stringify(body),
  });
}

async function statuses(times, ...args) {
  const result = [];
  for (let i = 0; i < times; i++) result.push((await request(...args)).status);
  return result;
}

const businessError = (message) => Object.assign(new Error(message), { status: 400 });
const repeat = (status, times) => Array(times).fill(status);

beforeEach(() => {
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(async () => {
  // express-rate-limit reports misconfigurations through console.error
  expect(console.error).not.toHaveBeenCalled();
  jest.restoreAllMocks();
  await new Promise((resolve) => {
    server.close(resolve);
    server.closeAllConnections();
  });
});

describe('POST /api/auth/sesion', () => {
  test('requests rejected by the validation count too', async () => {
    await startServer();
    const body = { email: { $ne: null }, password: 'secret' };
    expect(await statuses(11, 'POST', '/api/auth/sesion', { body })).toEqual([...repeat(400, 10), 429]);
    expect(AuthService.login).not.toHaveBeenCalled();
  });

  test('is blocked after 10 failed logins, without reaching the service', async () => {
    await startServer();
    AuthService.login.mockRejectedValue(businessError('Wrong credentials [password]'));

    expect(await statuses(10, 'POST', '/api/auth/sesion')).toEqual(repeat(400, 10));
    const blocked = await request('POST', '/api/auth/sesion');

    expect(blocked.status).toBe(429);
    expect(blocked.headers.get('retry-after')).toBe('900');
    expect(blocked.headers.get('content-type')).toMatch('application/json');
    expect(await blocked.json()).toBe('Too many attempts, please try again later');
    expect(AuthService.login).toHaveBeenCalledTimes(10);
  });

  test('successful logins do not count', async () => {
    await startServer();
    AuthService.login.mockResolvedValue({ user: {} });
    expect(await statuses(15, 'POST', '/api/auth/sesion')).toEqual(repeat(200, 15));
  });

  test('being blocked does not affect an existing session', async () => {
    await startServer();
    AuthService.login.mockRejectedValue(businessError('Wrong credentials [user]'));
    AuthService.validateToken.mockResolvedValue({ data: { userId: 'u1' } });
    UserHelper.getUserById.mockResolvedValue({ _id: 'u1' });
    UserHelper.sessionData.mockReturnValue({ user: {} });
    await statuses(11, 'POST', '/api/auth/sesion');

    expect((await request('GET', '/api/auth/sesion', { token: 't' })).status).toBe(200);
  });
});

describe('other /api/auth routes', () => {
  test('signup is blocked after 5 requests even though they succeed', async () => {
    await startServer();
    AuthService.signUp.mockResolvedValue({});
    expect(await statuses(6, 'POST', '/api/auth/user')).toEqual([...repeat(200, 5), 429]);
    expect(AuthService.signUp).toHaveBeenCalledTimes(5);
  });

  test('email confirmation is blocked after 20 requests', async () => {
    await startServer();
    AuthService.verifyEmail.mockRejectedValue(businessError('Wrong email confirmation link'));
    expect(await statuses(21, 'POST', '/api/auth/confirmar-email')).toEqual([
      ...repeat(400, 20),
      429,
    ]);
  });

  test('session check and token refresh allow heavy use', async () => {
    await startServer();
    AuthService.validateToken.mockResolvedValue({ data: { userId: 'u1' }, userId: 'u1' });
    AuthService.createAccessToken.mockReturnValue('new-token');
    UserHelper.getUserById.mockResolvedValue({ _id: 'u1' });
    UserHelper.sessionData.mockReturnValue({ user: {} });

    const token = 't';
    expect(await statuses(200, 'GET', '/api/auth/sesion', { token })).toEqual(repeat(200, 200));
    expect(await statuses(200, 'POST', '/api/auth/refresh-access-token', { token })).toEqual(
      repeat(200, 200)
    );
    const response = await request('GET', '/api/auth/sesion', { token });
    expect(response.headers.get('ratelimit-policy')).toMatch('q=1000');
  });
});

describe('PUT /api/user/password', () => {
  test('is limited per user, whatever the IP', async () => {
    await startServer();
    AuthService.validateToken.mockImplementation(async (token) => ({ data: { userId: token } }));
    UserHelper.getUserById.mockImplementation(async (_id) => ({ _id }));
    AuthService.changePassword.mockRejectedValue(businessError('Current password is incorrect'));

    for (let i = 0; i < 10; i++) {
      const options = { token: 'u1', ip: `203.0.113.${i}` };
      expect((await request('PUT', '/api/user/password', options)).status).toBe(400);
    }

    const ip = '203.0.113.99';
    expect((await request('PUT', '/api/user/password', { token: 'u1', ip })).status).toBe(429);
    expect((await request('PUT', '/api/user/password', { token: 'u2', ip })).status).toBe(400);
  });
});

describe('client IP behind a proxy', () => {
  const failLogin = () =>
    AuthService.login.mockRejectedValue(businessError('Wrong credentials [password]'));

  test('by default, clients behind a proxy on the same machine are told apart', async () => {
    await startServer();
    failLogin();
    await statuses(10, 'POST', '/api/auth/sesion', { ip: '203.0.113.1' });

    expect((await request('POST', '/api/auth/sesion', { ip: '203.0.113.1' })).status).toBe(429);
    expect((await request('POST', '/api/auth/sesion', { ip: '203.0.113.2' })).status).toBe(400);
  });

  test('addresses the client puts in the header itself are ignored', async () => {
    await startServer();
    failLogin();
    // The proxy appends the address it saw, so only the last one is real.
    for (let i = 0; i < 10; i++) {
      await request('POST', '/api/auth/sesion', { ip: `198.51.100.${i}, 203.0.113.1` });
    }
    const spoofed = await request('POST', '/api/auth/sesion', { ip: '198.51.100.99, 203.0.113.1' });
    expect(spoofed.status).toBe(429);
  });

  test('TRUST_PROXY can be set to a number of proxies', async () => {
    await startServer({ trustProxy: '2' });
    failLogin();
    const cdn = '192.0.2.1';
    await statuses(10, 'POST', '/api/auth/sesion', { ip: `203.0.113.1, ${cdn}` });

    const same = await request('POST', '/api/auth/sesion', { ip: `203.0.113.1, ${cdn}` });
    const other = await request('POST', '/api/auth/sesion', { ip: `203.0.113.2, ${cdn}` });
    expect(same.status).toBe(429);
    expect(other.status).toBe(400);
  });
});
