const BusinessError = require('../exception/BusinessError');

// Wording only: these messages end up in a toast. They describe what was
// expected and never include the received value (it may be a password).
function describeIssue(issue) {
  if (issue.input === undefined) return 'is required';
  if (issue.code === 'invalid_type') return `must be of type ${issue.expected}`;
  if (issue.code === 'too_small') return `must be at least ${issue.minimum}`;
  return undefined; // zod's default message
}

function check(schema, data, location) {
  const result = schema.safeParse(data, { error: describeIssue });
  if (result.success) return result.data;

  const { path, message } = result.error.issues[0];
  throw new BusinessError(`Invalid request: ${path.join('.') || location} ${message}`);
}

/**
 * Validates the given parts of a request before it reaches the controller.
 *
 * `req.body` is replaced with the parsed result, so keys missing from the
 * schema never get to the services. `params` and `query` are only checked:
 * in Express 5 `req.query` is a getter and can't be reassigned.
 */
module.exports = function validate({ body, params, query }) {
  return (req, res, next) => {
    try {
      if (params) check(params, req.params, 'params');
      if (query) check(query, req.query, 'query');
      // Express 5 leaves req.body undefined when no body was sent
      if (body) req.body = check(body, req.body === undefined ? {} : req.body, 'body');
      next();
    } catch (_err) {
      next(_err);
    }
  };
};
