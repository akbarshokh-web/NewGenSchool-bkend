const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('node:crypto');
const { z } = require('zod');
const Esp32Device = require('../models/Esp32Device');
const IotLog = require('../models/IotLog');
const { verifyToken, allowStaff } = require('../middleware/auth');
const { verifyDevice } = require('../middleware/deviceAuth');

const router = express.Router();
const createDeviceSchema = z.object({
  deviceId: z.string().trim().min(2).max(40).regex(/^[a-zA-Z0-9_-]+$/),
  name: z.string().trim().min(2).max(80),
  location: z.string().trim().min(2).max(100),
  classroom: z.string().trim().max(30).optional().default('Umumiy'),
  noiseThresholdDb: z.number().min(0).max(200).optional().default(80)
});
const ingestSchema = z.object({
  deviceId: z.string().trim().min(2).max(40),
  noiseDb: z.number().min(0).max(200).optional(),
  co2Ppm: z.number().min(0).max(100000).optional(),
  temperatureC: z.number().min(-80).max(150).optional(),
  waterLeak: z.boolean().optional().default(false)
});

function publicDevice(device) {
  return {
    id: device.id,
    deviceId: device.deviceId,
    name: device.name,
    location: device.location,
    classroom: device.classroom,
    noiseThresholdDb: device.noiseThresholdDb,
    status: device.status,
    lastSeen: device.lastSeen,
    createdAt: device.createdAt
  };
}

router.get('/devices', verifyToken, allowStaff, async (req, res) => {
  const query = req.user.role === 'teacher'
    ? { classroom: req.user.classroom || '__no_class_assigned__' }
    : {};
  const devices = await Esp32Device.find(query).sort({ createdAt: -1 }).lean();
  return res.json({ devices: devices.map((device) => ({
    id: String(device._id), deviceId: device.deviceId, name: device.name,
    location: device.location, classroom: device.classroom,
    noiseThresholdDb: device.noiseThresholdDb, status: device.status,
    lastSeen: device.lastSeen, createdAt: device.createdAt
  })) });
});

router.post('/devices', verifyToken, allowStaff, async (req, res) => {
  const parsed = createDeviceSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Qurilma ma’lumotlari noto‘g‘ri.', details: parsed.error.issues });
  const deviceKey = crypto.randomBytes(32).toString('hex');
  const device = await Esp32Device.create({
    ...parsed.data,
    classroom: req.user.role === 'teacher' ? (req.user.classroom || '__no_class_assigned__') : parsed.data.classroom,
    deviceId: parsed.data.deviceId.toUpperCase(),
    deviceKeyHash: await bcrypt.hash(deviceKey, 12),
    createdBy: req.user.sub
  });
  return res.status(201).json({
    message: 'Qurilma qo‘shildi. Kalit faqat hozir ko‘rsatiladi; uni xavfsiz joyga saqlang.',
    device: publicDevice(device),
    deviceKey
  });
});

router.delete('/devices/:deviceId', verifyToken, allowStaff, async (req, res) => {
  if (req.user.role !== 'director') {
    return res.status(403).json({ message: 'ESP32 qurilmalarini faqat direktor o‘chira oladi.' });
  }
  const deviceId = req.params.deviceId.trim().toUpperCase();
  const device = await Esp32Device.findOne({ deviceId });
  if (!device) return res.status(404).json({ message: 'Qurilma topilmadi.' });
  if (req.user.role === 'teacher' && (req.user.classroom || '') !== device.classroom) {
    return res.status(403).json({ message: 'Bu qurilma sizning sinfingizga tegishli emas.' });
  }
  await Promise.all([
    Esp32Device.deleteOne({ _id: device._id }),
    IotLog.deleteMany({ device: device._id })
  ]);
  return res.json({ ok: true });
});

router.post('/ingest', verifyDevice, async (req, res) => {
  const parsed = ingestSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Sensor ma’lumotlari yaroqsiz.', details: parsed.error.issues });
  const device = req.device;
  const { noiseDb, co2Ppm, temperatureC, waterLeak } = parsed.data;
  const isCritical = waterLeak || (noiseDb !== undefined && noiseDb >= device.noiseThresholdDb);
  device.status = 'faol';
  device.lastSeen = new Date();
  await device.save();
  const log = await IotLog.create({
    device: device._id, deviceId: device.deviceId, location: device.location,
    classroom: device.classroom, noiseDb, co2Ppm, temperatureC, waterLeak, isCritical
  });
  const payload = {
    id: String(log._id), deviceId: log.deviceId, location: log.location,
    classroom: log.classroom, noiseDb: log.noiseDb, co2Ppm: log.co2Ppm,
    temperatureC: log.temperatureC, waterLeak: log.waterLeak,
    isCritical: log.isCritical, receivedAt: log.receivedAt
  };
  if (isCritical) req.app.get('io').to('staff_alerts').emit('esp32:alert', payload);
  return res.status(201).json({ ok: true, isCritical, logId: String(log._id) });
});

router.get('/logs', verifyToken, allowStaff, async (req, res) => {
  const query = req.user.role === 'teacher'
    ? { classroom: req.user.classroom || '__no_class_assigned__' }
    : {};
  const logs = await IotLog.find(query).sort({ receivedAt: -1 }).limit(100).lean();
  return res.json({ logs });
});

module.exports = router;
