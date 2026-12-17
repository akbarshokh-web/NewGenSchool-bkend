require('dotenv').config();

const http = require('node:http');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { connectDatabase } = require('./config/db');
const { STAFF_ROLES } = require('./config/roles');
const authRoutes = require('./routes/authRoutes');
const iotRoutes = require('./routes/iotRoutes');
const aiRoutes = require('./routes/aiRoutes');
const { notFound, errorHandler } = require('./middleware/errors');

const required = ['JWT_SECRET'];
for (const key of required) {
  if (!process.env[key]) {
    console.error(`${key} .env faylida kiritilmagan.`);
    process.exit(1);
  }
}
if (!process.env.MONGODB_URI && !process.env.MONGO_URI) {
  console.error('MONGODB_URI yoki MONGO_URI .env faylida kiritilmagan.');
  process.exit(1);
}
if (process.env.JWT_SECRET.length < 32) {
  console.error('JWT_SECRET kamida 32 belgidan iborat bo‘lishi kerak.');
  process.exit(1);
}

const defaultFrontendUrls = 'http://localhost:5173,https://new-gen-school.vercel.app';
const origins = (process.env.FRONTEND_URLS || process.env.FRONTEND_URL || defaultFrontendUrls)
  .split(',').map((origin) => origin.trim().replace(/\/+$/, '')).filter(Boolean);
const corsOptions = {
  origin(origin, callback) {
    if (!origin || origins.includes(origin)) return callback(null, true);
    return callback(new Error('Bu sayt manziliga CORS ruxsati berilmagan.'));
  },
  methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Device-Key']
};

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: corsOptions, maxHttpBufferSize: 1e6 });

app.set('io', io);
app.disable('x-powered-by');
app.use(helmet());
app.use(cors(corsOptions));
app.use(express.json({ limit: '32kb' }));
app.use('/api/v1', rateLimit({ windowMs: 60 * 1000, limit: 120, standardHeaders: 'draft-8', legacyHeaders: false }));
app.use('/api/v1/auth/login', rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-8', legacyHeaders: false }));

app.get('/api/v1/health', (req, res) => {
  res.json({ status: 'ok', database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected' });
});
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/iot', iotRoutes);
app.use('/api/v1/ai', aiRoutes);
app.use(notFound);
app.use(errorHandler);

io.use((socket, next) => {
  try {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error('Kirish tokeni kerak.'));
    const user = jwt.verify(token, process.env.JWT_SECRET, { issuer: 'newgenschool-api' });
    if (!STAFF_ROLES.includes(user.role)) return next(new Error('Bu ulanish uchun ruxsat yo‘q.'));
    socket.data.user = user;
    return next();
  } catch {
    return next(new Error('Token yaroqsiz yoki muddati tugagan.'));
  }
});

io.on('connection', (socket) => {
  socket.join('staff_alerts');
  if (socket.data.user.classroom) socket.join(`class_${socket.data.user.classroom}`);
});

const port = Number(process.env.PORT || 5000);
connectDatabase()
  .then(() => server.listen(port, () => console.log(`NEWGEN School API ${port}-portda ishlayapti.`)))
  .catch((error) => {
    console.error('MongoDB ulanish xatosi:', error.message);
    process.exit(1);
  });

function shutdown() {
  io.close();
  mongoose.connection.close().finally(() => process.exit(0));
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
