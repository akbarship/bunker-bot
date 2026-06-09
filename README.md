# Bunker Telegram boti

Telegram guruhida do'stlar bilan Bunker o'ynash uchun sodda bot.

Har bir o'yin boshlanganda DeepSeek yangi falokat, yangi bunker va har bir o'yinchi uchun noyob qahramon yaratadi. Statik qahramonlar va zaxira generator yo'q. O'yin tili odatiy holatda o'zbekcha, ammo aniq so'rov bo'lsa yaratilgan matn boshqa tilda ham bo'lishi mumkin.

## Qoidalar

1. Boshlovchi `/newgame` buyrug'i bilan o'yin yaratadi.
2. O'yinchilarda qabul kartasi ostidagi `Qo'shilish` tugmasini bosish uchun 2 daqiqa bor. Shaxsiy chat ochilgach `Start` bosilsa, o'yinchining ismi darhol ro'yxatga qo'shiladi. Guruhda `/join` yuborish ham mumkin.
3. Boshlovchi yoki guruh administratori `/begin` buyrug'ini yuboradi.
4. Bot yangi o'yin yaratadi va har bir ishtirokchiga maxfiy qahramonini yuboradi.
5. Har bir raundda har bir o'yinchi 2 daqiqa ichida tugma orqali bitta xususiyatini ochadi. Vaqtida ochmaganlar bunkerdan chiqariladi.
6. Shundan so'ng hamma kimni chiqarish uchun ovoz beradi.
7. Bunkerda doim 2 ta joy bor. Oxirgi ikki o'yinchi g'olib bo'ladi.

Ovozlar teng bo'lsa, hech kim chiqarilmaydi. Har bir ovoz berish 60 soniyadan keyin avtomatik tugaydi. Boshlovchi yoki guruh administratori uni `/vote` buyrug'i bilan ertaroq boshlashi yoki taymerni daqiqalarda belgilashi mumkin, masalan `/vote 2`. `/endvote` ovoz berishni darhol yakunlaydi.

O'yinchilar ro'yxati bitta qisqa qabul kartasida ko'rsatiladi va `/join` hamda `/leave` buyruqlaridan keyin yangilanadi.

Boshlovchi o'yinni 2 daqiqa ichida `/begin` buyrug'i bilan boshlashi kerak. Qabul vaqti tugaganda o'yin boshlanmagan bo'lsa, u avtomatik bekor qilinadi va o'chiriladi. Boshlovchi yoki guruh administratori `/extend` yoki `/extend 3` orqali qabul vaqtini uzaytirishi mumkin.

## Buyruqlar

| Buyruq | Amal |
| --- | --- |
| `/newgame` | O'yin yaratish |
| `/join` | O'yinga qo'shilish |
| `/leave` | O'yin boshlanishidan oldin chiqish |
| `/players` | O'yinchilarni ko'rsatish |
| `/begin` | O'yinni boshlash |
| `/extend [1-10]` | Qabul vaqtini uzaytirish |
| `/profile` | Shaxsiy chatda maxfiy qahramonni ko'rsatish |
| `/cards` | Harakat kartalaringiz (shaxsiy chatda) |
| `/admin` | Admin panel (faqat bot adminlari uchun, shaxsiy chatda) |
| `/discuss [1-5]` | Muhokama taymerini ochish |
| `/status` | O'yin holatini ko'rsatish |
| `/profiles` | Ochilgan xususiyatlarni ko'rsatish |
| `/vote [1-10]` | Daqiqalik taymer bilan ovoz berishni boshlash |
| `/votemode open\|anon` | Ochiq yoki anonim ovoz (boshlovchi) |
| `/endvote` | Ovoz berishni ertaroq yakunlash |
| `/stats` | Shaxsiy statistikangiz |
| `/leaderboard` | Eng zo'r o'yinchilar |
| `/stopgame` | O'yinni yakunlash |
| `/deletegame` | O'yinni butunlay o'chirish |
| `/help` | Qoidalarni ko'rsatish |

## Qo'shimcha imkoniyatlar

- **AI yakun** — oxirgi ikki o'yinchi qolgach, DeepSeek ular bunkerda omon qoladimi-yo'qmi haqida 1-2 jumlalik yakun yozadi.
- **Harakat kartalari** — har bir o'yinchi 1 ta maxsus karta oladi: 🛰 Skaner (yashirin xususiyatni ochadi), 🛡 Bron (ovozlardan himoya), ✖️2 Ikki ovoz.
- **Vskrytie** — chiqarilgan o'yinchining to'liq kartasi ko'rsatiladi.
- **Ochiq/anonim ovoz** va **dramatik 10 soniya sanog'i**.
- **Statistika va reyting** — `/stats` va `/leaderboard` (MongoDB'da saqlanadi).
- **Admin panel** — `/admin` orqali umumiy statistika, bot adminlarini qo'shish va user/guruh/all broadcast yuborish. Broadcast admin yuborgan xabarni aynan nusxalaydi, shuning uchun matn, rasm va video ishlaydi.

## Ishga tushirish

1. [@BotFather](https://t.me/BotFather) orqali bot yarating.
2. DeepSeek API kalitini oling.
3. MongoDB ma'lumotlar bazasini tayyorlang.
4. Bog'liqliklarni o'rnating va `.env` faylini yarating:

   ```bash
   npm install
   cp .env.example .env
   ```

5. `.env` faylini to'ldiring:

   ```env
   BOT_TOKEN=bot_tokeni
   DEEPSEEK_API_KEY=deepseek_kaliti
   DEEPSEEK_MODEL=deepseek-v4-flash
   DEEPSEEK_BASE_URL=https://api.deepseek.com
   DATABASE_URL=mongodb+srv://user:password@host/bunker
   DATABASE_NAME=bunker
   ADMIN_IDS=123456789,987654321
   WEBHOOK_DOMAIN=
   PORT=10000
   ```

6. Botni ishga tushiring:

   ```bash
   npm start
   ```

## Ma'lumotlar ombori

O'yinlar, statistika, kontaktlar va adminlar MongoDB'da Mongoose orqali saqlanadi — `DATABASE_URL` majburiy. Bot `games`, `player_stats`, `bot_contacts`, `bot_admins`, `app_stats` va `game_completions` kolleksiyalarini ishlatadi. Agar ulanish URL ichida database nomi bo'lmasa, `DATABASE_NAME` qo'shing.

```env
DATABASE_URL=mongodb+srv://user:password@host/bunker
DATABASE_NAME=bunker
ADMIN_IDS=123456789
```

`ADMIN_IDS` birinchi adminlarni seed qilish uchun ishlatiladi. Keyin adminlar botning shaxsiy chatida `/admin` yuborib paneldan yangi admin qo'shishi mumkin.

Guruh administratori huquqlari kerak emas. BotFather ichidagi Privacy Mode rejimini o'chirish shart emas.

Buyruqlar menyusi bot har ishga tushganda Telegram'da avtomatik ro'yxatdan o'tkaziladi (guruh va shaxsiy chat uchun alohida). Bot nomi va tavsifi BotFather orqali sozlanadi.

## Tekshirish

```bash
npm test
npm run check
```
