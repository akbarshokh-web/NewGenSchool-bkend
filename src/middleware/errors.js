function notFound(req, res) {
  res.status(404).json({ message: 'API manzili topilmadi.' });
}

function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  if (Number.isInteger(error.status) && error.status >= 400 && error.status < 600) {
    return res.status(error.status).json({ message: error.message });
  }
  if (error.name === 'ValidationError' || error.name === 'ZodError') {
    return res.status(400).json({ message: 'Yuborilgan ma’lumotlar yaroqsiz.', details: error.issues || undefined });
  }
  if (error.code === 11000) return res.status(409).json({ message: 'Bu ID yoki login avval ro‘yxatdan o‘tgan.' });
  console.error(error);
  return res.status(500).json({ message: 'Serverda kutilmagan xato yuz berdi.' });
}

module.exports = { notFound, errorHandler };
