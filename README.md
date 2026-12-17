# NEWGEN School backend

Node.js + Express API, MongoDB/Mongoose ma’lumotlar bazasi va Socket.IO orqali xodimlarga jonli IoT ogohlantirishlarini yuboradi. Kod `src/` ichida mas’uliyatiga qarab alohida fayllarga ajratilgan.

## Papkalar

```text
src/
├── config/       # MongoDB ulanishi va ruxsat etilgan rollar
├── middleware/   # JWT, ESP32 kaliti, xatolar
├── models/       # User, Esp32Device, IotLog MongoDB sxemalari
├── routes/       # Login va ESP32 API manzillari
├── scripts/      # Dastlabki admin va foydalanuvchi yaratish
└── server.js     # Express, Socket.IO, xavfsizlik middleware’lari
```

## 1. Kerakli dasturlar

- Node.js 20 yoki yangiroq va npm.
- MongoDB Atlas loyihasi yoki ishlayotgan MongoDB serveri.

Atlas’da database user yarating va deployment serveringizning IP manzilini Network Access ro‘yxatiga kiriting. Mahalliy sinovda `localhost` ishlatilishi mumkin. MongoDB ulanish URI’sini `.env` dagi `MONGODB_URI` ga qo‘ying. Parolda `@`, `#`, `/` kabi belgilar bo‘lsa, URI ichida percent-encode qiling.

## 2. Muhit sozlamalari

`.env` fayli backend papkasida bor. `MONGODB_URI` va `JWT_SECRET` ni to‘ldiring. JWT sirini yaratish uchun backend papkasida:

```powershell
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

Chiqqan qiymatni `JWT_SECRET` ga kiriting. `FRONTEND_URLS` bir nechta manzilni vergul bilan qabul qiladi, masalan `http://localhost:5173,https://new-gen-school.vercel.app`. `GEMINI_API_KEY` hozircha AI endpointiga ulanmagan, shu sabab ixtiyoriy.

`.env` maxfiy kalitlarni saqlaydi va `.gitignore` orqali Git’ga kirmaydi. Bu kalitlarni frontend `.env` fayliga yoki `VITE_` prefiksli o‘zgaruvchilarga joylamang.

## 3. O‘rnatish va serverni ishga tushirish

Backend papkasida terminal oching:

```powershell
npm.cmd run setup
npm.cmd run dev
```

Ishlab chiqarish serveri uchun `npm start`. Server ishga tushishi uchun MongoDB manzili va kamida 32 belgili JWT siri to‘ldirilishi kerak. Lokal `GET http://localhost:5000/api/v1/health` (yoki production `https://new-gen-school-bkend.vercel.app/api/v1/health`) MongoDB holatini ko‘rsatadi.

- `POST /api/v1/ai/tts` — matnni ElevenLabs orqali `audio/mpeg` ovozga o‘giradi (`ELEVENLABS_API_KEY`, standart erkak/yigit ovozi `ELEVENLABS_VOICE_ID=TX3LPaxmHKxFdv7VOQHJ`, model `ELEVENLABS_MODEL_ID=eleven_v3`; faqat JWT bilan).

## Production (Vercel) manzillari

- **Backend URL:** `https://new-gen-school-bkend.vercel.app/` (API bazasi: `https://new-gen-school-bkend.vercel.app/api/v1`)
- **Frontend URL:** `https://new-gen-school.vercel.app/`
- **CORS (`FRONTEND_URLS`):** `http://localhost:5173,https://new-gen-school.vercel.app`

## 4. Birinchi direktor va foydalanuvchilar

Foydalanuvchi paroli xesh ko‘rinishida saqlanadi. Ochiq ro‘yxatdan o‘tish API’si ataylab yo‘q.

Birinchi direktor yaratish uchun `.env` dagi `BOOTSTRAP_ADMIN_USERNAME`, `BOOTSTRAP_ADMIN_PASSWORD` (kamida 12 belgi) va `BOOTSTRAP_ADMIN_NAME` ni vaqtincha to‘ldirib, bir marta:

```powershell
npm run seed:admin
```

Keyin bu uchta qiymatni `.env` dan olib tashlang. Boshqa xodimlarni yoki foydalanuvchilarni qo‘shishda `NEW_USER_USERNAME`, `NEW_USER_PASSWORD`, `NEW_USER_NAME`, `NEW_USER_ROLE` va kerak bo‘lsa `NEW_USER_CLASSROOM` ni vaqtincha to‘ldiring, so‘ng:

```powershell
npm run create:user
```

Role qiymatlari: `student`, `parent`, `teacher`, `psychologist`, `zavuch`, `director`. Foydalanuvchi yaratgach, vaqtinchalik maydonlarni `.env` dan o‘chiring. Login uchun `POST /api/v1/auth/login` ga `{ "username": "...", "password": "..." }` yuboriladi.

## 5. API manzillari

| Method | URL | Ruxsat | Vazifasi |
|---|---|---|---|
| `GET` | `/api/v1/health` | Ochiq | Server va MongoDB holati |
| `POST` | `/api/v1/auth/login` | Ochiq, so‘rov limiti bor | Login, JWT token qaytaradi |
| `GET` | `/api/v1/auth/me` | JWT | Joriy foydalanuvchini olish |
| `GET` | `/api/v1/iot/devices` | JWT, maktab xodimi | Qurilmalar ro‘yxati |
| `POST` | `/api/v1/iot/devices` | JWT, maktab xodimi | ESP32 qo‘shish; qurilma kalitini bir marta qaytaradi |
| `DELETE` | `/api/v1/iot/devices/:deviceId` | JWT, maktab xodimi | Qurilma va uning loglarini o‘chirish |
| `POST` | `/api/v1/iot/ingest` | ESP32 kaliti | Sensor o‘lchovini yozish |
| `GET` | `/api/v1/iot/logs` | JWT, maktab xodimi | Oxirgi 100 IoT yozuvini olish |

Xodim rollari `teacher`, `psychologist`, `zavuch`, `director`. Ustoz qurilmalarni faqat o‘z sinfi bo‘yicha ko‘radi/o‘chiradi. IoT sensor loglari 90 kundan keyin MongoDB TTL indeksi bilan tozalanadi.

### ESP32 telemetriya namunasi

`POST /api/v1/iot/ingest` so‘roviga `x-device-key` headerini va JSON tanasini yuboring:

```json
{
  "deviceId": "ESP32-01",
  "noiseDb": 66,
  "co2Ppm": 720,
  "temperatureC": 23.5,
  "waterLeak": false
}
```

Suv sizishi yoki shovqin sozlangan chegaradan oshsa, token bilan Socket.IO ga ulangan xodimlarga `esp32:alert` hodisasi yuboriladi. Socket ulanishida `auth: { token: "JWT" }` ishlatiladi. ESP32 kalitini boshqa odam bilan ulashmang; kalit yaratilganda bir marta ko‘rsatiladi.

## Muhim holат

Backend alohida ishlaydi. Hozirgi frontenddagi ESP32 boshqaruv oynasi demo `localStorage` ашигладаг; API ва Socket.IO bilan ulash uchun frontend API/Socket klientini ham alohida o‘zgartirish kerak. Backendni tayyorlash bu integratsiyani avtomatik yoqmaydi.

Backend parol API:
- `GET /api/v1/auth/users` (super admin)
- `PATCH /api/v1/auth/users/:userId/password` `{ "newPassword": "kamida-12-belgi" }` (super admin)
- `PATCH /api/v1/auth/password` `{ "currentPassword": "...", "newPassword": "kamida-12-belgi" }` (joriy foydalanuvchi)

MongoDB ulanish nomi `.env` da `MONGO_URI` yoki `MONGODB_URI` bo‘lishi mumkin.
# NewGenSchool-bkend
