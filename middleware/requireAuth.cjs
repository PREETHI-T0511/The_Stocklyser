function createRequireAuth({ User, jwt, jwtSecret, cookieName }) {
  return async function requireAuth(req, res, next) {
    const token = req.cookies[cookieName];
    if (!token) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    let payload;
    try {
      payload = jwt.verify(token, jwtSecret);
    } catch {
      return res.status(401).json({ error: 'Invalid or expired session' });
    }

    try {
      const user = await User.findById(payload.sub)
        .select('_id email paperTrading paperTradingVersion screener screenerVersion');
      if (!user) {
        return res.status(401).json({ error: 'Invalid or expired session' });
      }

      req.authUser = user;
      return next();
    } catch (error) {
      return next(error);
    }
  };
}

module.exports = { createRequireAuth };
