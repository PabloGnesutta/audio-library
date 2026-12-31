import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { authGuard } from '../../src/router/index';
import store from '../../src/store';
import eventBus from '../../src/plugins/event-bus';
import AuthController from '../../src/controller/auth-controller';

vi.mock('../../src/controller/auth-controller', () => ({ default: { verifySession: vi.fn() } }));

const onToast = vi.fn();
const home = { name: 'Home', meta: { requiresAuth: true } };

beforeEach(() => {
  vi.resetAllMocks();
  localStorage.clear();
  eventBus.$on('push_toast', onToast);
});

afterEach(() => eventBus.$off('push_toast'));

async function navigate(to = home) {
  const next = vi.fn();
  await authGuard(to, {}, next);
  expect(next).toHaveBeenCalledTimes(1);
  return next.mock.calls[0][0];
}

describe('auth guard', () => {
  test('without a stored session goes to login silently and without a request', async () => {
    expect(await navigate()).toEqual({ name: 'Login' });
    expect(AuthController.verifySession).not.toHaveBeenCalled();
    expect(onToast).not.toHaveBeenCalled();
  });

  test('a valid session loads the user and lets the navigation through', async () => {
    localStorage.setItem('accessToken', 'token');
    AuthController.verifySession.mockResolvedValue({ data: { user: { email: 'me@mail.com' }, folders: [] } });

    expect(await navigate()).toBeUndefined();
    expect(store.getters['auth/user'].email).toBe('me@mail.com');
  });

  test.each([401, 403])('a session rejected with %i is cleared and goes to login silently', async (status) => {
    localStorage.setItem('accessToken', 'token');
    AuthController.verifySession.mockRejectedValue({ response: { status, data: 'Permission denied' } });

    expect(await navigate()).toEqual({ name: 'Login' });
    expect(localStorage.getItem('accessToken')).toBeNull();
    expect(onToast).not.toHaveBeenCalled();
  });

  test.each([
    ['a server error', { response: { status: 500, data: 'System error' } }, 'System error'],
    ['a network error', new Error('Network Error'), 'Network Error'],
  ])('%s is still toasted', async (_name, error, msg) => {
    localStorage.setItem('accessToken', 'token');
    AuthController.verifySession.mockRejectedValue(error);

    expect(await navigate()).toEqual({ name: 'Login' });
    expect(onToast).toHaveBeenCalledWith({ msg, success: false });
  });

  test('public routes are not checked', async () => {
    expect(await navigate({ name: 'Login', meta: {} })).toBeUndefined();
    expect(AuthController.verifySession).not.toHaveBeenCalled();
  });
});
