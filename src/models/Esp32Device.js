const mongoose = require('mongoose');

const esp32DeviceSchema = new mongoose.Schema({
  deviceId: { type: String, required: true, unique: true, uppercase: true, trim: true, maxlength: 40 },
  name: { type: String, required: true, trim: true, maxlength: 80 },
  location: { type: String, required: true, trim: true, maxlength: 100 },
  classroom: { type: String, default: 'Umumiy', trim: true, maxlength: 30 },
  deviceKeyHash: { type: String, required: true, select: false },
  noiseThresholdDb: { type: Number, default: 80, min: 0, max: 200 },
  sensors: {
    microphone: { type: Boolean, default: true },
    waterLeak: { type: Boolean, default: true },
    co2AndTemp: { type: Boolean, default: true }
  },
  status: { type: String, enum: ['faol', 'kutishda', 'oflayn'], default: 'kutishda' },
  lastSeen: { type: Date, default: null },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }
}, { timestamps: true });

module.exports = mongoose.model('Esp32Device', esp32DeviceSchema);
