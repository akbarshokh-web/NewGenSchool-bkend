const bcrypt = require('bcryptjs');
const Esp32Device = require('../models/Esp32Device');

async function verifyDevice(req, res, next) {
  const deviceId = String(req.body.deviceId || '').trim().toUpperCase();
  const deviceKey = req.get('x-device-key') || '';
  if (!deviceId || !deviceKey) {
    return res.status(401).json({ message: 'deviceId va x-device-key yuborilishi kerak.' });
  }
  const device = await Esp32Device.findOne({ deviceId }).select('+deviceKeyHash');
  if (!device || !(await bcrypt.compare(deviceKey, device.deviceKeyHash))) {
    return res.status(401).json({ message: 'Qurilma kaliti yoki ID noto‘g‘ri.' });
  }
  req.device = device;
  return next();
}

module.exports = { verifyDevice };
