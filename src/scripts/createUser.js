require('dotenv').config();

const bcrypt = require('bcryptjs');
const { connectDatabase } = require('../config/db');
const User = require('../models/User');

const roles = ['student', 'parent', 'teacher', 'psychologist', 'zavuch', 'director'];

async function main() {
  const { NEW_USER_USERNAME, NEW_USER_PASSWORD, NEW_USER_NAME, NEW_USER_ROLE, NEW_USER_CLASSROOM = '' } = process.env;
  if (!NEW_USER_USERNAME || !NEW_USER_PASSWORD || !NEW_USER_NAME || !NEW_USER_ROLE) {
    throw new Error('NEW_USER_USERNAME, NEW_USER_PASSWORD, NEW_USER_NAME va NEW_USER_ROLE maydonlarini vaqtincha .env ga kiriting.');
  }
  if (!roles.includes(NEW_USER_ROLE)) throw new Error(`NEW_USER_ROLE quyidagilardan biri bo‘lsin: ${roles.join(', ')}.`);
  if (NEW_USER_PASSWORD.length < 12) throw new Error('Parol kamida 12 belgidan iborat bo‘lsin.');
  await connectDatabase();
  const username = NEW_USER_USERNAME.trim().toLowerCase();
  if (await User.exists({ username })) throw new Error('Bu login allaqachon mavjud.');
  const passwordHash = await bcrypt.hash(NEW_USER_PASSWORD, 12);
  await User.create({
    username, passwordHash, fullName: NEW_USER_NAME.trim(),
    role: NEW_USER_ROLE, classroom: NEW_USER_CLASSROOM.trim()
  });
  console.log(`Foydalanuvchi yaratildi: ${username} (${NEW_USER_ROLE}). Endi vaqtinchalik maydonlarni .env dan o‘chiring.`);
}

main()
  .catch((error) => { console.error(error.message); process.exitCode = 1; })
  .finally(async () => {
    const mongoose = require('mongoose');
    await mongoose.connection.close();
  });
