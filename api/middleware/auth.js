import jwt from 'jsonwebtoken';

// Protects a route: requires an "Authorization: Bearer <token>" header with a valid JWT.
// On success, the token's payload ({ sub, email, role, iat, exp }) is available as req.user.
export function requireAuth(req, res, next) {
  const header = req.headers.authorization;
  if (!header) {
    return res.status(401).json({ error: 'Authorization header missing' });
  }

  // Expect exactly "Bearer <token>" (the word Bearer is case-insensitive, per the HTTP spec).
  const match = header.match(/^Bearer\s+(\S+)$/i);
  if (!match) {
    return res.status(401).json({ error: 'Authorization header must be in the format: Bearer <token>' });
  }

  // A missing secret is a server misconfiguration, not the client's fault: send it to the error handler (500).
  // Checked here because jsonwebtoken would report it as "invalid token", blaming the client.
  if (!process.env.JWT_SECRET) {
    return next(new Error('JWT_SECRET is not set'));
  }

  try {
    // Only accept HS256, the algorithm /login signs with, so a token can't pick a weaker one.
    req.user = jwt.verify(match[1], process.env.JWT_SECRET, { algorithms: ['HS256'] });
    return next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Token expired' });
    }
    // Any other failure here is a bad token, never a server fault: the secret was checked above.
    // That includes tokens whose middle part was edited: it then decodes to broken JSON, and
    // jsonwebtoken throws a plain SyntaxError (not a JsonWebTokenError) before checking the
    // signature. Treating only JsonWebTokenError as 401 turned those into 500s.
    return res.status(401).json({ error: 'Invalid token' });
  }
}
