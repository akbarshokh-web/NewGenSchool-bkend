const mongoose = require('mongoose');
const { setServers } = require('node:dns/promises');

setServers(['1.1.1.1', '8.8.8.8']);

async function connectDatabase() {
  const uri = process.env.MONGODB_URI || process.env.MONGO_URI;
  if (!uri) throw new Error('MONGODB_URI .env faylida to‘ldirilmagan.');
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  console.log('MongoDB bilan ulanish tayyor.');
}

module.exports = { connectDatabase };
