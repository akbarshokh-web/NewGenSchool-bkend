const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { z } = require('zod');
const User = require('../models/User');
const Attendance = require('../models/Attendance');
const { verifyToken, allowRoles, allowStaff } = require('../middleware/auth');

const router = express.Router();
const loginSchema = z.object({
  username: z.string().trim().min(1).max(80),
  password: z.string().min(1).max(200)
});

router.post('/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Login yoki parol formati xato.' });
  const username = parsed.data.username.toLowerCase();
  const user = await User.findOne({ username, active: true }).select('+passwordHash');
  if (!user || !(await bcrypt.compare(parsed.data.password, user.passwordHash))) {
    return res.status(401).json({ message: 'Login yoki parol noto‘g‘ri.' });
  }
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    return res.status(500).json({ message: 'Server JWT_SECRET sozlamasi to‘ldirilmagan.' });
  }
  const token = jwt.sign(
    { sub: user.id, role: user.role, classroom: user.classroom },
    process.env.JWT_SECRET,
    { expiresIn: '8h', issuer: 'newgenschool-api' }
  );
  return res.json({
    token,
    user: { id: user.id, username: user.username, fullName: user.fullName, role: user.role, classroom: user.classroom, mustChangePassword: user.mustChangePassword }
  });
});

router.get('/me', verifyToken, async (req, res) => {
  const user = await User.findById(req.user.sub).select('username fullName role classroom active');
  if (!user || !user.active) return res.status(401).json({ message: 'Foydalanuvchi faol emas.' });
  return res.json({ user });
});

router.patch('/password', verifyToken, allowStaff, async (req, res) => {
  const parsed = z.object({ currentPassword: z.string().min(1).max(200), newPassword: z.string().min(12).max(200) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Joriy parol va kamida 12 belgili yangi parol kiriting.' });
  const user = await User.findById(req.user.sub).select('+passwordHash');
  if (!user || !user.active || !(await bcrypt.compare(parsed.data.currentPassword, user.passwordHash))) {
    return res.status(401).json({ message: 'Joriy parol noto‘g‘ri.' });
  }
  user.passwordHash = await bcrypt.hash(parsed.data.newPassword, 12);
  user.mustChangePassword = false;
  await user.save();
  return res.json({ ok: true, message: 'Parol yangilandi.' });
});

router.get('/users', verifyToken, allowRoles('zavuch', 'director'), async (_req, res) => {
  const users = await User.find({}).select('username fullName role classroom active createdAt').sort({ fullName: 1 }).lean();
  return res.json({ users: users.map(({ _id, ...user }) => ({ id: String(_id), ...user })) });
});

const createStudentSchema = z.object({
  username: z.string().trim().min(3).max(80).regex(/^[a-zA-Z0-9._-]+$/),
  password: z.string().min(12).max(200),
  fullName: z.string().trim().min(3).max(100),
  classroom: z.string().trim().min(1).max(30)
});

router.get('/students', verifyToken, allowStaff, async (_req, res) => {
  const students = await User.find({ role: 'student' })
    .select('username fullName classroom active createdAt coinBalance')
    .sort({ fullName: 1 }).lean();
  const dateKey = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Tashkent' });
  const studentIds = students.map((student) => student._id);
  const [todayRecords, presentCounts] = await Promise.all([
    Attendance.find({ student: { $in: studentIds }, dateKey }).select('student status').lean(),
    Attendance.aggregate([{ $match: { student: { $in: studentIds }, status: 'present' } }, { $group: { _id: '$student', count: { $sum: 1 } } }])
  ]);
  const todayById = new Map(todayRecords.map((record) => [String(record.student), record.status]));
  const countById = new Map(presentCounts.map((record) => [String(record._id), record.count]));
  return res.json({ students: students.map(({ _id, ...student }) => ({
    id: String(_id), ...student,
    todayAttendance: todayById.get(String(_id)) || null,
    attendanceDays: countById.get(String(_id)) || 0
  })) });
});

router.post('/students/:studentId/attendance', verifyToken, allowStaff, async (req, res) => {
  const parsed = z.object({ status: z.enum(['present', 'absent']) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Davomat holati present yoki absent bo‘lsin.' });
  const student = await User.findOne({ _id: req.params.studentId, role: 'student', active: true }).select('classroom');
  if (!student) return res.status(404).json({ message: 'Faol o‘quvchi topilmadi.' });
  const dateKey = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Tashkent' });
  const record = await Attendance.findOneAndUpdate(
    { student: student.id, dateKey },
    { $set: { classroom: student.classroom, status: parsed.data.status, markedBy: req.user.sub, markedAt: new Date() } },
    { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
  );
  return res.json({ attendance: { dateKey: record.dateKey, status: record.status, markedAt: record.markedAt } });
});

router.post('/students', verifyToken, allowStaff, async (req, res) => {
  const parsed = createStudentSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'O‘quvchi ma’lumotlarini tekshiring. Parol kamida 12 belgi, sinf va to‘liq ism kiritilishi kerak.' });
  const username = parsed.data.username.toLowerCase();
  if (await User.exists({ username })) return res.status(409).json({ message: 'Bu login allaqachon ishlatilgan.' });
  const student = await User.create({
    username,
    passwordHash: await bcrypt.hash(parsed.data.password, 12),
    fullName: parsed.data.fullName,
    classroom: parsed.data.classroom,
    role: 'student'
  });
  return res.status(201).json({
    student: { id: student.id, username: student.username, fullName: student.fullName, classroom: student.classroom, active: student.active, createdAt: student.createdAt }
  });
});

router.patch('/users/:userId/password', verifyToken, allowRoles('zavuch', 'director'), async (req, res) => {
  const parsed = z.object({ newPassword: z.string().min(12).max(200) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Yangi parol kamida 12 belgidan iborat bo‘lsin.' });
  const user = await User.findById(req.params.userId);
  if (!user || !user.active) return res.status(404).json({ message: 'Faol foydalanuvchi topilmadi.' });
  user.passwordHash = await bcrypt.hash(parsed.data.newPassword, 12);
  await user.save();
  return res.json({ ok: true, message: `${user.username} paroli yangilandi.` });
});

module.exports = router;
