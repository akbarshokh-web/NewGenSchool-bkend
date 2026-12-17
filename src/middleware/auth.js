const jwt = require('jsonwebtoken');
const { STAFF_ROLES } = require('../config/roles');

function verifyToken(req, res, next) {
  const header = req.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return res.status(401).json({ message: 'Kirish tokeni kerak.' });
  try {
    if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
      return res.status(500).json({ message: 'Serverdagi JWT_SECRET sozlanmagan.' });
    }
    req.user = jwt.verify(token, process.env.JWT_SECRET, { issuer: 'newgenschool-api' });
    return next();
  } catch {
    return res.status(401).json({ message: 'Token yaroqsiz yoki muddati tugagan.' });
  }
}

function allowRoles(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ message: 'Bu amal uchun ruxsat yo‘q.' });
    }
    return next();
  };
}

function allowStaff(req, res, next) {
  return allowRoles(...STAFF_ROLES)(req, res, next);
}

module.exports = { verifyToken, allowRoles, allowStaff };
