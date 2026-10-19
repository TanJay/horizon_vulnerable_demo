'use strict';

const jwt = require('jsonwebtoken');

const ALGORITHM = 'HS256';

function createAuth({ secret, issuer, tokenTtl }) {
  function issueToken(user) {
    return jwt.sign({ role: user.role }, secret, {
      algorithm: ALGORITHM,
      subject: String(user.id),
      issuer,
      expiresIn: tokenTtl,
    });
  }

  function verifyToken(token) {
    return jwt.verify(token, secret, { algorithms: [ALGORITHM], issuer });
  }

  // Express middleware: requires `Authorization: Bearer <token>`.
  function requireAuth(req, res, next) {
    const header = req.get('authorization') || '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) {
      return res.status(401).json({ error: 'missing bearer token' });
    }
    try {
      req.user = verifyToken(token);
      return next();
    } catch (err) {
      return res.status(401).json({ error: 'invalid token' });
    }
  }

  return { issueToken, verifyToken, requireAuth };
}

module.exports = { createAuth };
