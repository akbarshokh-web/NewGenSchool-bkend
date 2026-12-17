const mongoose = require('mongoose');

const iotLogSchema = new mongoose.Schema({
  device: { type: mongoose.Schema.Types.ObjectId, ref: 'Esp32Device', required: true, index: true },
  deviceId: { type: String, required: true, index: true },
  location: { type: String, required: true },
  classroom: { type: String, default: 'Umumiy' },
  noiseDb: { type: Number, min: 0, max: 200 },
  co2Ppm: { type: Number, min: 0, max: 100000 },
  temperatureC: { type: Number, min: -80, max: 150 },
  waterLeak: { type: Boolean, default: false },
  isCritical: { type: Boolean, default: false, index: true },
  receivedAt: { type: Date, default: Date.now }
}, { versionKey: false });

iotLogSchema.index({ receivedAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 90 });

module.exports = mongoose.model('IotLog', iotLogSchema);
