# AI Studio Chat — GitHub Pages

Статический сайт AI-чата для GitHub Pages.

## Что умеет

- Чат с AI через OpenAI Responses API.
- Streaming-ответы.
- Markdown и подсветка кода.
- Генерация изображений через Images API.
- Загрузка TXT, MD, CSV, JSON, HTML, CSS, JS, TS, Python, PDF и изображений.
- Анализ файлов в браузере.
- Локальная история чатов через `localStorage`.
- Экспорт чата в Markdown, JSON и HTML.
- Готовый workflow для GitHub Pages.

## Важно про API-ключ

Эта версия работает без backend, поэтому API-ключ хранится в браузере пользователя.

Это нормально для личного инструмента или BYOK-сценария, где каждый пользователь вводит свой ключ.  
Это не подходит для публичного SaaS, где ты хочешь использовать свой скрытый ключ.

Для продакшена нужен backend-proxy:

```text
GitHub Pages frontend -> твой backend -> OpenAI API
```

## Как залить на GitHub Pages

### Вариант 1: через веб-интерфейс GitHub

1. Создай новый репозиторий на GitHub.
2. Загрузи все файлы из этой папки в корень репозитория.
3. Открой `Settings` → `Pages`.
4. В `Build and deployment` выбери `GitHub Actions`.
5. Workflow `.github/workflows/pages.yml` сам задеплоит сайт.
6. Ссылка появится в разделе `Settings` → `Pages`.

### Вариант 2: через git

```bash
git init
git add .
git commit -m "Initial AI chat GitHub Pages app"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPO.git
git push -u origin main
```

Потом включи GitHub Pages в настройках репозитория.

## Как пользоваться

1. Открой сайт.
2. Нажми `Настройки API`.
3. Вставь OpenAI API key.
4. Выбери модели.
5. Пиши сообщения, генерируй код, картинки и анализируй файлы.

## Модели по умолчанию

- Текст: `gpt-4.1-mini`
- Изображения: `gpt-image-1`

Можно поменять в настройках сайта.

## Если API запросы не проходят

Проверь:

- API key правильный.
- На аккаунте есть доступ к выбранным моделям.
- В `Base URL` указано `https://api.openai.com/v1`.
- Браузер или расширение не блокирует запросы.
- Для корпоративной сети может понадобиться backend-proxy.

## Структура

```text
.
├── index.html
├── style.css
├── app.js
├── .nojekyll
├── README.md
└── .github/
    └── workflows/
        └── pages.yml
```
