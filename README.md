# CRM система (React + FastAPI + SQLite)

Простая CRM-система для хранения базы клиентов с возможностью:
- добавления, редактирования и удаления клиентов,
- поиска по номеру телефона,
- смены статуса клиента,
- экспорта базы в Excel,
- логирования действий.

## Стек:

**Backend**: Python 3.10+, FastAPI, SQLAlchemy, SQLite, OpenPyXL <br>
**Frontend**: React (create-react-app), CSS (без Tailwind) <br>
**База**: SQLite (автоматически создаётся при запуске)

## 📂 Структура проекта
```
crm-project/
│── backend/
│   ├── main.py              # Основной файл FastAPI
│   ├── crm.db               # SQLite база (создаётся автоматически)
│   └── requirements.txt     # зависимости Python
│
│── frontend/
│   ├── public/
│   ├── src/
│   │   ├── App.js           # основной React компонент
│   │   ├── App.css          # стили
│   │   └── index.js
│   └── package.json
│
└── README.md
```

## 🚀 Запуск проекта

### 1. Клонировать репозиторий
```
   git clone https://github.com/username/crm-project.git <br>
   cd crm-project
```

### 2. Настройка и запуск backend (FastAPI)

Перейти в папку *backend*:
```
cd backend
```
Создать виртуальное окружение и установить зависимости:
```
python -m venv venv
source venv/bin/activate   # Linux/macOS
venv\Scripts\activate      # Windows

pip install -r requirements.txt
```
requirements.txt
```
fastapi
uvicorn
sqlalchemy
pydantic
openpyxl
```

Запуск сервера:
```
uvicorn main:app --reload
```

**Backend доступен на:**
👉 http://127.0.0.1:8000

**Swagger документация:**
👉 http://127.0.0.1:8000/docs

При первом запуске автоматически создаётся файл базы данных _crm.db_.

### 3. Настройка и запуск frontend (React)

Перейти в папку frontend:
```
cd ../frontend
```

Установить зависимости:
```
npm install
```

Запустить dev-сервер:
```
npm start
```

**Frontend доступен на:**
👉 http://localhost:3000

## 📌 Основные возможности
🔍 Поиск по номеру

- Введите телефон → система проверит наличие в базе.

- Если клиент найден → показывается его имя и данные.

- Если не найден → сообщение, что можно добавить.

➕ Добавление клиента

- Заполните форму (название и телефон обязательны).

- Если номер уже есть в базе → будет ошибка.

✏️ Редактирование клиента

- Нажмите ✏️ → откроется модальное окно.

- Можно изменить имя, телефон, email, статус.

🗑️ Удаление

- Нажмите 🗑️ → клиент удаляется из базы.

📊 Экспорт в Excel

- Нажмите кнопку «Экспорт в Excel» → скачается файл clients.xlsx.

🗄️ База данных

- Используется SQLite (файл crm.db).

- Таблица создаётся автоматически при запуске.

- При желании можно заменить на PostgreSQL (через SQLAlchemy).

📡 API эндпоинты (FastAPI)

- GET /clients → получить список клиентов

- POST /clients → добавить клиента

- PATCH /clients/{id} → обновить клиента

- DELETE /clients/{id} → удалить клиента

- GET /check/{phone} → проверить, есть ли телефон в базе

- GET /export → экспорт в Excel


📒 Дальнейшие улучшения

Авторизация пользователей (JWT, роли: админ/менеджер).

Импорт CSV/XLSX файлов в базу.

История действий по каждому клиенту (подробный лог).

Интеграция с Telegram-ботом для работы с базой.