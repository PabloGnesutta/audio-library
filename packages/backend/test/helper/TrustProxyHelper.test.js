const { parseTrustProxy } = require('../../src/helper/TrustProxyHelper');

describe('parseTrustProxy', () => {
  test.each([
    [undefined, 'loopback'],
    ['', 'loopback'],
    ['false', false],
    ['0', 0],
    ['1', 1],
    ['10.0.0.0/8, 127.0.0.1', '10.0.0.0/8, 127.0.0.1'],
  ])('%p becomes %p', (value, expected) => {
    expect(parseTrustProxy(value)).toBe(expected);
  });

  test('refuses to trust every proxy', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    expect(parseTrustProxy('true')).toBe('loopback');
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});
