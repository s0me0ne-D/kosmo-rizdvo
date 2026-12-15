# Космо-Різдво

Браузерна ізометрична гра для різдвяного хакатону: астронавт на ракеті збирає цукерки і кульки,
повертає прикраси на ялинку і тікає від боса Сварлюка та його Колючок.

Стек: Vite + ванільний JS + three.js.

## Як запустити локально

Потрібен Node.js 20.19+ або 22.12+.

```bash
npm install
npm run dev      # dev-сервер, відкрий посилання з терміналу
npm run build    # продакшн-збірка в dist/
npm run preview  # перегляд зібраної версії
```

## Деплой

Кожен push у `main` збирає гру і публікує її на GitHub Pages
(`.github/workflows/deploy.yml`). Один раз потрібно увімкнути
**Settings → Pages → Source: GitHub Actions**.

Гра буде доступна за адресою: https://s0me0ne-d.github.io/kosmo-rizdvo/

## Структура

```
src/
  core/      ігровий цикл, стани, EventBus
  world/     сітка, рівні, побудова мапи
  entities/  гравець, вороги, бос, снаряди
  systems/   AI, зіткнення, очки, power-ups
  render/    рендер, камера, ефекти
  input/     клавіатура, тач
  audio/     звук і музика
  ui/        HUD, меню
  net/       таблиця рекордів
```

Прогрес по кроках: [CHECKLIST.md](CHECKLIST.md). Асети і ліцензії: [CREDITS.md](CREDITS.md).
