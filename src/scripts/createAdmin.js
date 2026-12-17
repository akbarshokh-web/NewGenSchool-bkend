require('dotenv').config();

const bcrypt = require('bcryptjs');
const { connectDatabase } = require('../config/db');
const User = require('../models/User');

async function main() {
  const { BOOTSTRAP_ADMIN_USERNAME, BOOTSTRAP_ADMIN_PASSWORD, BOOTSTRAP_ADMIN_NAME } = process.env;
  if (!BOOTSTRAP_ADMIN_USERNAME || !BOOTSTRAP_ADMIN_PASSWORD || !BOOTSTRAP_ADMIN_NAME) {
    throw new Error('BOOTSTRAP_ADMIN_USERNAME, BOOTSTRAP_ADMIN_PASSWORD va BOOTSTRAP_ADMIN_NAME ni .env ga vaqtincha kiriting.');
  }
  if (BOOTSTRAP_ADMIN_PASSWORD.length < 8) throw new Error("Bootstrap password must be at least 8 characters; it will be replaced on first login.");
  await connectDatabase();
  const username = BOOTSTRAP_ADMIN_USERNAME.trim().toLowerCase();
  if (await User.exists({ username })) throw new Error('Bu admin login allaqachon mavjud.');
  const passwordHash = await bcrypt.hash(BOOTSTRAP_ADMIN_PASSWORD, 12);
  await User.create({ username, passwordHash, fullName: BOOTSTRAP_ADMIN_NAME.trim(), role: 'director', mustChangePassword: true });
  console.log(`Direktor admin yaratildi: ${username}. Endi boshlang‘ich admin parolini .env dan o‘chirib tashlang.`);
}

main()
  .catch((error) => { console.error(error.message); process.exitCode = 1; })
  .finally(async () => {
    const mongoose = require('mongoose');
    await mongoose.connection.close();
  });
