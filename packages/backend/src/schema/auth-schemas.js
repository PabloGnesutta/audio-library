const { z } = require('zod');

// Types only: email format and credentials are checked by AuthService, and
// password rules here could lock out existing accounts.
const signUp = z.object({
  email: z.string(),
  password: z.string(),
  name: z.string().nullish(),
});

const login = z.object({
  email: z.string(),
  password: z.string(),
});

const verifyEmail = z.object({ token: z.string() });

module.exports = { signUp, login, verifyEmail };
