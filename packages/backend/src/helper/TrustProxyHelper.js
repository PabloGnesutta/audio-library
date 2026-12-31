// Express only believes X-Forwarded-For when the request comes from a proxy
// it was told to trust. 'loopback' covers the usual deployment (nginx on the
// same machine) and can't be abused by a client that reaches the app
// directly, since its address isn't a loopback one.
const DEFAULT_TRUST_PROXY = 'loopback';

/**
 * Turns the TRUST_PROXY env var into a value for app.set('trust proxy', ...):
 * a number of proxies, a list of addresses/subnets, or 'false' for none.
 */
exports.parseTrustProxy = (value) => {
  const setting = (value || '').trim();
  if (!setting) return DEFAULT_TRUST_PROXY;
  if (setting === 'false') return false;
  if (setting === 'true') {
    // Would let anyone pick their own IP, and so skip the rate limits.
    console.warn(`(!) TRUST_PROXY=true is not safe, using '${DEFAULT_TRUST_PROXY}' instead`);
    return DEFAULT_TRUST_PROXY;
  }
  if (/^\d+$/.test(setting)) return Number(setting);
  return setting;
};
