const jwt = require('jsonwebtoken');
require('dotenv').config();

module.exports = async (req, res, next) => {
  const authHeader = req.header('Authorization');
  if (!authHeader) {
    return res.status(401).json({ message: 'No authorization token, access denied' });
  }

  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer') {
    return res.status(401).json({ message: 'Authorization format must be Bearer <token>' });
  }

  // Both Compose and Kubernetes resolve this internal identity service.
  if (process.env.SERVICE_ROLE === 'notes') {
    try {
      const response = await fetch('http://noteflow-identity-api:5000/api/auth/me', {
        headers: { Authorization: authHeader },
        redirect: 'error',
        signal: AbortSignal.timeout(3000)
      });
      if ([401, 403, 404].includes(response.status)) {
        return res.status(401).json({ message: 'Invalid session' });
      }
      if (!response.ok) throw new Error('Identity unavailable');
      const user = await response.json();
      if (!user?.id) throw new Error('Missing identity');
      req.user = { id: user.id };
    } catch {
      return res.status(503).json({ message: 'Identity service unavailable' });
    }
    return next();
  }

  const token = parts[1];
  try {
    const decoded = jwt.verify(token, process.env.AUTH_SECRET || 'fallback_secret_for_development_purposes');
    req.user = { id: decoded.id };
    next();
  } catch (error) {
    res.status(401).json({ message: 'Token is not valid' });
  }
};
