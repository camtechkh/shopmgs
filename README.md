# ប្រព័ន្ធគ្រប់គ្រងហាង (Shop System) — Next.js + Neon + Vercel

ប្រព័ន្ធលក់-ទិញ-ស្ដុក ច្រើនគណនី (multi-tenant) ច្រើនសាខា ជាភាសាខ្មែរ ដោយផ្អែកលើ Apps Script ចាស់។

## មុខងារសំខាន់
- **គណនីធំ (ម្ចាស់ហាង)** ចុះឈ្មោះខ្លួនឯងបាន (`/register`) → បង្កើតសាខា និងបុគ្គលិកផ្ទាល់ខ្លួន
- **Super Admin (អ្នក)** → `/admin` មើលចំនួនហាង ចំនួនអ្នកប្រើ អ្នកសកម្ម ការលក់សរុប ផ្អាក/លុបហាង កំណត់ពាក្យសម្ងាត់
- តួនាទី: `owner` (ម្ចាស់ហាង) · `manager` (ម្ចាស់សាខា) · `seller` (អ្នកលក់/ភ្នាក់ងារ) · `viewer` (អ្នកមើល)
- **ការអនុម័ត**: អ្នកលក់លក់ចេញ → វិក្កយបត្រ "រង់ចាំអនុម័ត" (ស្ដុកមិនទាន់កាត់ ប្រាក់មិនទាន់កត់) → ម្ចាស់សាខា/ម្ចាស់ហាងអនុម័ត ទើបកាត់ស្ដុក និងកត់ប្រាក់។ ការទទួលប្រាក់ជំពាក់ ចំណូល ចំណាយ របស់អ្នកលក់ក៏ត្រូវអនុម័តដែរ។ (បិទ/បើកក្នុង ការកំណត់)
- ស្ដុក (ledger) · ទិញចូល · លក់ចេញ · សេវាកម្ម · កេស/ឯកតា · លក់រាយ/ដុំ · USD + ៛ · ផ្ទេរស្ដុករវាងសាខា · កែតម្រូវស្ដុក
- **ជំពាក់**: អតិថិជនជំពាក់ + យើងជំពាក់អ្នកផ្គត់ផ្គង់ មានថ្ងៃកំណត់ (ហួសកំណត់ / ដល់ថ្ងៃនេះ / មិនទាន់ដល់)
- របាយការណ៍: ផ្ទាំងគ្រប់គ្រង · លក់/ទិញតាម ថ្ងៃ ខែ ទំនិញ ក្រុម អតិថិជន អ្នកលក់ សាខា វិធីបង់ · **តាមអ្នកលក់/សាខា** (លក់អ្វី បានប៉ុន្មាន អតិថិជនជំពាក់ ដល់ថ្ងៃទារឬនៅ)
- **បិទបញ្ជី**: របាយការណ៍ចំណេញ/លំហូរសាច់ប្រាក់ + ចាក់សោទិន្នន័យដល់កាលបរិច្ឆេទ
- គ្រប់តារាង: ស្វែងរក · តម្រៀប · filter · សរុប · **Export Excel / PDF / រូបភាព** · វិក្កយបត្រ A4/A5/80mm
- ពុម្ពអក្សរខ្មែរ (ជ្រើសក្នុង ការកំណត់): Battambang, Hanuman, Kantumruy Pro, Noto Sans Khmer, Siemreap, Moul, Koulen (host ខ្លួនឯង ពី `@fontsource` មិនពឹង Google)

## ដំឡើង (Deploy)

### ១. Neon (Postgres)
Vercel → Storage → **Neon** → Create (ឬ neon.tech) → ចម្លង **Pooled connection string** ជា `DATABASE_URL`

### ២. GitHub
```bash
git init && git add . && git commit -m "init"
git branch -M main
git remote add origin https://github.com/YOU/shop-system.git
git push -u origin main
```

### ៣. Vercel
Import repo → បន្ថែម Environment Variables (មើល `.env.example`):

| ឈ្មោះ | តម្លៃ |
|---|---|
| `DATABASE_URL` | Neon pooled URL |
| `AUTH_SECRET` | ខ្សែអក្សរចៃដន្យ ≥ 32 តួ (`openssl rand -base64 32`) |
| `SUPERADMIN_USERNAME` / `SUPERADMIN_PASSWORD` | គណនី Super Admin របស់អ្នក |
| `SETUP_KEY` | key ឯកជនសម្រាប់ run setup ម្តង |
| `ALLOW_REGISTER` | `1` = អ្នកណាក៏ចុះឈ្មោះហាងបាន · `0` = បិទ |

Deploy រួច បើក **`https://SITE/api/setup?key=SETUP_KEY`** ម្តង → បង្កើតតារាង + Super Admin។
បន្ទាប់មកចូល `/login` ដោយគណនី Super Admin → `/admin`។ (អាចលុប `SETUP_KEY` ចេញបន្ទាប់ពីប្រើ)

ឬ run ក្នុងម៉ាស៊ីន: `cp .env.example .env.local` (កែ) → `npm i` → `npm run db:migrate` → `npm run dev`

## ចំណាំ
- ទិន្នន័យទាំងអស់ត្រូវបានបំបែកតាម `account_id` (គណនីធំ) ហើយរាល់ query ត្រូវ filter តាមសាខាដែល user មានសិទ្ធិ។
- ពាក្យសម្ងាត់ hash ដោយ bcrypt, session ជា JWT cookie (httpOnly).
- រូបទំនិញរក្សាទុកក្នុង DB (បង្រួមរូបនៅ browser) — បើមានរូបច្រើនខ្លាំង គួរប្តូរទៅ Vercel Blob។
- ស្ដុក = ផលបូកនៃ `stock_moves`; ចលនាត្រូវបង្កើតតែពេលវិក្កយបត្របានអនុម័ត។

## ហាងគម្រូ (Demo)
ក្នុង `/admin` (Super Admin) ចុច **🧪 បង្កើតហាងគម្រូ** → បង្កើតហាង ២ ជាមួយទិន្នន័យពេញលេញ (ទំនិញ ស្ដុក ទិញ លក់ ជំពាក់ ចំណូលចំណាយ រង់ចាំអនុម័ត)។
ចុច **🗑 លុបហាងគម្រូទាំងអស់** ដើម្បីលុបតែហាងគម្រូ (ហាងពិតមិនប៉ះពាល់)។ ពាក្យសម្ងាត់ទាំងអស់: `Demo@1234`

| ហាង | គណនី |
|---|---|
| គម្រូ ១ (១ សាខា) | `demo1_owner`, អ្នកលក់ `demo1_seller1`, `demo1_seller2` |
| គម្រូ ២ (៣ សាខា) | `demo2_owner`, ម្ចាស់សាខា `demo2_mgr_sr`, `demo2_mgr_btb`, អ្នកលក់ `demo2_seller1..4`, អ្នកមើល `demo2_viewer` |
