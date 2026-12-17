const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true, trim: true, lowercase: true },
  passwordHash: { type: String, required: true, select: false },
  fullName: { type: String, required: true, trim: true, maxlength: 100 },
  role: {
    type: String,
    required: true,
    enum: ['student', 'parent', 'teacher', 'psychologist', 'zavuch', 'director']
  },
  classroom: { type: String, trim: true, maxlength: 30, default: '' },
  coinBalance: { type: Number, min: 0, default: 0 },
  active: { type: Boolean, default: true },
  mustChangePassword: { type: Boolean, default: false }
}, { timestamps: true });

module.exports = mongoose.model('User', userSchema);
