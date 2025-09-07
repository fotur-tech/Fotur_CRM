import React, { createContext, useContext, useEffect, useState } from "react";
import "./App.css";

// ==================================================================================
//  Готовый single-file App.js с простой авторизацией (JWT), логином, ролями и
//  интеграцией с вашим FastAPI-бэкендом.
//
//  Что делать:
//  1) Замените ваш src/App.js на этот файл.
//  2) Убедитесь, что бэкенд реализует /token и /me и поддерживает Authorization: Bearer <token>.
//  3) Текущая логика фронта использует localStorage для токена и user.
//  4) Сервер валидацию ролей должен делать сам (это важно). Фронт только прячет кнопки.
// ==================================================================================

// -------------------- Простая утилита fetch с авторизацией ----------------------
async function authFetch(url, options = {}) {
  const headers = options.headers ? { ...options.headers } : {};
  const token = localStorage.getItem("token");
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(url, { ...options, headers });

  // если токен просрочен или невалиден — очистим и перезагрузим страницу (чтобы показать логин)
  if (res.status === 401) {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    // небольшая защита от бесконечного цикла
    try { window.location.reload(); } catch (e) { /* ignore */ }
  }

  return res;
}

// -------------------- AuthContext для удобства -------------------------------
const AuthContext = createContext();

function AuthProvider({ children }) {
  const [token, setToken] = useState(localStorage.getItem("token") || null);
  const [user, setUser] = useState(() => {
    const raw = localStorage.getItem("user");
    return raw ? JSON.parse(raw) : null;
  });

  useEffect(() => {
    if (token) localStorage.setItem("token", token); else localStorage.removeItem("token");
  }, [token]);

  useEffect(() => {
    if (user) localStorage.setItem("user", JSON.stringify(user)); else localStorage.removeItem("user");
  }, [user]);

  const logout = () => {
    setToken(null);
    setUser(null);
    localStorage.removeItem("token");
    localStorage.removeItem("user");
  };

  return (
      <AuthContext.Provider value={{ token, setToken, user, setUser, logout }}>
        {children}
      </AuthContext.Provider>
  );
}

// -------------------- Компонент логина ---------------------------------------
function Login() {
  const { setToken, setUser } = useContext(AuthContext);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const body = new URLSearchParams();
      body.append("username", username);
      body.append("password", password);

      const res = await fetch("https://fotur-crm.onrender.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: body.toString(),
      });

      if (!res.ok) {
        alert("Неверные учетные данные");
        setLoading(false);
        return;
      }

      const data = await res.json();
      const token = data.access_token;
      setToken(token);
      localStorage.setItem("token", token);

      // запросим /me чтобы получить роль и username
      const meRes = await fetch("https://fotur-crm.onrender.com/me", { headers: { Authorization: `Bearer ${token}` } });
      if (!meRes.ok) {
        alert("Не удалось получить информацию о пользователе");
        setLoading(false);
        return;
      }
      const me = await meRes.json();
      setUser(me);

    } catch (err) {
      console.error(err);
      alert("Ошибка при логине");
    } finally {
      setLoading(false);
    }
  };

  return (
      <form onSubmit={handleSubmit} className="login-form">
        <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Логин" required />
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Пароль" required />
        <button type="submit" disabled={loading}>{loading ? "Вход..." : "Войти"}</button>
      </form>
  );
}

// -------------------- Главный App -------------------------------------------
function AppInner() {
  const { token, user, logout, setUser } = useContext(AuthContext);

  const [clients, setClients] = useState([]);
  const [searchPhone, setSearchPhone] = useState("");
  const [foundClient, setFoundClient] = useState(null);
  const [sortOrder, setSortOrder] = useState("asc");
  const [statusFilter, setStatusFilter] = useState("all");
  const [importFile, setImportFile] = useState(null);

  const [newClient, setNewClient] = useState({
    name: "",
    phone: "",
    email: "",
    telegram: "",
    contact_person: "",
    type: "",
    niche: "",
    source: "",
    link: "",
    comment: "",
    status: "новый",
  });
  const [editingClient, setEditingClient] = useState(null);

  // при монтировании — если есть токен, получаем /me и список клиентов
  useEffect(() => {
    async function init() {
      const localToken = localStorage.getItem("token");
      if (!localToken) return;

      // Попробуем получить /me — если не ок, уберём токен
      try {
        const meRes = await fetch("https://fotur-crm.onrender.com/me", { headers: { Authorization: `Bearer ${localToken}` } });
        if (!meRes.ok) {
          logout();
          return;
        }
        const me = await meRes.json();
        setUser(me);
        await loadClients();
      } catch (e) {
        console.error(e);
        logout();
      }
    }
    init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadClients = async () => {
    const res = await authFetch("https://fotur-crm.onrender.com/clients");
    if (!res.ok) return; // authFetch уже обработает 401
    const data = await res.json();
    setClients(data);
  };

  // ------------------ Проверка по номеру ------------------
  const handleSearchPhone = async () => {
    if (!searchPhone) return;
    const res = await authFetch(`https://fotur-crm.onrender.com/check/${encodeURIComponent(searchPhone)}`);
    if (!res.ok) return;
    const data = await res.json();
    if (data.exists) setFoundClient(data.client);
    else {
      setFoundClient(null);
      alert("Клиент с таким номером не найден. Можно добавить новый.");
      setNewClient((p) => ({ ...p, phone: searchPhone }));
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    if (editingClient) setEditingClient({ ...editingClient, [name]: value });
    else setNewClient({ ...newClient, [name]: value });
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Точно удалить клиента?")) return;
    const res = await authFetch(`https://fotur-crm.onrender.com/clients/${id}`, { method: "DELETE" });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      alert("Ошибка при удалении: " + (err.detail || res.status));
      return;
    }
    await loadClients();
  };

  const handleAddClient = async () => {
    const res = await authFetch("https://fotur-crm.onrender.com/clients", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newClient),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      alert("Ошибка при добавлении: " + (err.detail || res.status));
      return;
    }
    await loadClients();
    setNewClient({ name: "", phone: "", email: "", telegram: "", contact_person: "", type: "", niche: "", source: "", link: "", comment: "", status: "новый" });
  };

  const handleEditClient = (client) => setEditingClient(client);

  const handleSaveEdit = async () => {
    const res = await authFetch(`https://fotur-crm.onrender.com/clients/${editingClient.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(editingClient),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      alert("Ошибка при сохранении: " + (err.detail || res.status));
      return;
    }
    setEditingClient(null);
    await loadClients();
  };

  const handleStatusChange = async (id, status) => {
    const client = clients.find((c) => c.id === id);
    if (!client) return;
    const updatedClient = { ...client, status };
    const res = await authFetch(`https://fotur-crm.onrender.com/clients/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updatedClient),
    });
    if (!res.ok) {
      alert("Не удалось поменять статус");
      return;
    }
    await loadClients();
  };

  // ------------------ Экспорт / импорт ------------------
  const downloadFile = async (url, filename) => {
    const res = await authFetch(url);
    if (!res.ok) { alert("Ошибка при загрузке"); return; }
    const blob = await res.blob();
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    link.click();
  };

  const handleImportSQL = async () => {
    if (!importFile) return alert("Выберите файл SQL для импорта");
    const formData = new FormData();
    formData.append("file", importFile);
    const res = await authFetch("https://fotur-crm.onrender.com/import/sql", { method: "POST", body: formData });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      alert("Ошибка импорта: " + (err.detail || res.status));
      return;
    }
    alert("Импорт выполнен");
    await loadClients();
  };

  // сортировка и фильтрация
  const filteredClients = [...clients]
      .filter((c) => (statusFilter === "all" ? true : c.status === statusFilter))
      .sort((a, b) => (sortOrder === "asc" ? a.id - b.id : b.id - a.id));

  // права на фронте (для UX) — окончательная проверка на сервере
  const canEdit = user && (user.role === "editor" || user.role === "admin");
  const canDelete = user && user.role === "admin";
  const canImport = user && user.role === "admin";

  return (
      <div className="container">
        <h1>CRM система</h1>

        {/* Верхняя панель: логин / инфо о пользователе */}
        {!user ? (
            <Login />
        ) : (
            <div style={{ marginBottom: 12 }}>
              <b>Пользователь:</b> {user.username} ({user.role}) {" "}
              <button onClick={() => { logout(); }}>Выйти</button>
            </div>
        )}

        {/* Поиск по номеру */}
        <div className="form">
          <h3>Проверка номера</h3>
          <input type="text" placeholder="Введите телефон" value={searchPhone} onChange={(e) => setSearchPhone(e.target.value)} />
          <button onClick={handleSearchPhone}>Проверить</button>
        </div>

        {foundClient && (
            <div className="found-client">
              <h3>Найден клиент:</h3>
              <p><b>Название:</b> {foundClient.name}</p>
              <p><b>Телефон:</b> {foundClient.phone}</p>
              <p><b>Email:</b> {foundClient.email}</p>
              <p><b>Telegram:</b> {foundClient.telegram}</p>
              <p><b>Контактное лицо:</b> {foundClient.contact_person}</p>
              <p><b>Тип:</b> {foundClient.type}</p>
              <p><b>Ниша:</b> {foundClient.niche}</p>
              <p><b>Источник:</b> {foundClient.source}</p>
              <p><b>Ссылка:</b> {foundClient.link}</p>
              <p><b>Комментарий:</b> {foundClient.comment}</p>
              <p><b>Статус:</b> {foundClient.status}</p>
            </div>
        )}

        {/* Добавление нового клиента (видно только если авторизован и есть права на добавление) */}
        {user && canEdit && (
            <div className="form">
              <h3>Добавить клиента</h3>
              <input name="name" placeholder="Название" value={newClient.name} onChange={handleChange} />
              <input name="phone" placeholder="Телефон" value={newClient.phone} onChange={handleChange} />
              <input name="email" placeholder="Email" value={newClient.email} onChange={handleChange} />
              <input name="telegram" placeholder="Telegram" value={newClient.telegram} onChange={handleChange} />
              <input name="contact_person" placeholder="Контактное лицо" value={newClient.contact_person} onChange={handleChange} />
              <input name="type" placeholder="Тип (холодный, теплый...)" value={newClient.type} onChange={handleChange} />
              <input name="niche" placeholder="Ниша бизнеса" value={newClient.niche} onChange={handleChange} />
              <input name="source" placeholder="Источник (сайт, карты...)" value={newClient.source} onChange={handleChange} />
              <input name="link" placeholder="Ссылка" value={newClient.link} onChange={handleChange} />
              <textarea name="comment" placeholder="Комментарий" value={newClient.comment} onChange={handleChange} />
              <select name="status" value={newClient.status} onChange={handleChange}>
                <option value="новый">Новый</option>
                <option value="прозвонен">Прозвонен</option>
                <option value="переговоры">Переговоры</option>
                <option value="в работе">В работе</option>
                <option value="завершён">Завершён</option>
                <option value="постобслуживание">Постобслуживание</option>
                <option value="отказ">Отказ</option>
              </select>
              <button onClick={handleAddClient}>Добавить</button>
            </div>
        )}

        {/* Редактирование клиента */}
        {editingClient && canEdit && (
            <div className="form edit-form">
              <h3>Редактировать клиента</h3>
              <input name="name" placeholder="Название" value={editingClient.name} onChange={handleChange} />
              <input name="phone" placeholder="Телефон" value={editingClient.phone} onChange={handleChange} />
              <input name="email" placeholder="Email" value={editingClient.email} onChange={handleChange} />
              <input name="telegram" placeholder="Telegram" value={editingClient.telegram} onChange={handleChange} />
              <input name="contact_person" placeholder="Контактное лицо" value={editingClient.contact_person} onChange={handleChange} />
              <input name="type" placeholder="Тип" value={editingClient.type} onChange={handleChange} />
              <input name="niche" placeholder="Ниша бизнеса" value={editingClient.niche} onChange={handleChange} />
              <input name="source" placeholder="Источник" value={editingClient.source} onChange={handleChange} />
              <input name="link" placeholder="Ссылка" value={editingClient.link} onChange={handleChange} />
              <textarea name="comment" placeholder="Комментарий" value={editingClient.comment} onChange={handleChange} />
              <select name="status" value={editingClient.status} onChange={handleChange}>
                <option value="новый">Новый</option>
                <option value="прозвонен">Прозвонен</option>
                <option value="переговоры">Переговоры</option>
                <option value="в работе">В работе</option>
                <option value="завершён">Завершён</option>
                <option value="постобслуживание">Постобслуживание</option>
                <option value="отказ">Отказ</option>
              </select>
              <button onClick={handleSaveEdit}>Сохранить</button>
              <button onClick={() => setEditingClient(null)}>Отмена</button>
            </div>
        )}

        {/* Экспорт / Импорт */}
        {user && (
            <div className="form">
              <h3>Экспорт / Импорт</h3>
              <button onClick={() => downloadFile("https://fotur-crm.onrender.com/export", "clients.xlsx")}>Экспорт Excel</button>
              <button onClick={() => downloadFile("https://fotur-crm.onrender.com/export/sql", "crm_dump.sql")}>Экспорт SQL</button>
              <input type="file" accept=".sql" onChange={(e) => setImportFile(e.target.files[0])} />
              {canImport ? <button onClick={handleImportSQL}>Импорт SQL</button> : <button disabled title="Требуются права администратора">Импорт (только admin)</button>}
            </div>
        )}

        {/* Панель фильтров */}
        <div style={{ marginBottom: "15px" }}>
          <label>
            Сортировка по ID: {" "}
            <select value={sortOrder} onChange={(e) => setSortOrder(e.target.value)}>
              <option value="asc">По возрастанию</option>
              <option value="desc">По убыванию</option>
            </select>
          </label>

          <label style={{ marginLeft: "20px" }}>
            Фильтр по статусу: {" "}
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="all">Все</option>
              <option value="новый">Новый</option>
              <option value="прозвонен">Прозвонен</option>
              <option value="переговоры">Переговоры</option>
              <option value="в работе">В работе</option>
              <option value="завершён">Завершён</option>
              <option value="постобслуживание">Постобслуживание</option>
              <option value="отказ">Отказ</option>
            </select>
          </label>
        </div>

        {/* Таблица клиентов */}
        <div className="table-container">
          <table>
            <thead>
            <tr>
              <th>ID</th>
              <th>Название</th>
              <th>Телефон</th>
              <th>Email</th>
              <th>Telegram</th>
              <th>Контактное лицо</th>
              <th>Тип</th>
              <th>Ниша</th>
              <th>Источник</th>
              <th>Ссылка</th>
              <th>Комментарий</th>
              <th>Статус</th>
              <th>Действия</th>
            </tr>
            </thead>
            <tbody>
            {filteredClients.map((c) => (
                <tr key={c.id}>
                  <td>{c.id}</td>
                  <td>{c.name}</td>
                  <td>{c.phone}</td>
                  <td>{c.email}</td>
                  <td>{c.telegram}</td>
                  <td>{c.contact_person}</td>
                  <td>{c.type}</td>
                  <td>{c.niche}</td>
                  <td>{c.source}</td>
                  <td>{c.link}</td>
                  <td>{c.comment}</td>
                  <td>
                    <select value={c.status} onChange={(e) => handleStatusChange(c.id, e.target.value)}>
                      <option value="новый">Новый</option>
                      <option value="прозвонен">Прозвонен</option>
                      <option value="переговоры">Переговоры</option>
                      <option value="в работе">В работе</option>
                      <option value="завершён">Завершён</option>
                      <option value="постобслуживание">Постобслуживание</option>
                      <option value="отказ">Отказ</option>
                    </select>
                  </td>
                  <td>
                    {canEdit ? <button className="edit" onClick={() => handleEditClient(c)}>Редактировать</button> : <button disabled title="Недостаточно прав">Редактировать</button>}
                    {canDelete ? <button className="delete" onClick={() => handleDelete(c.id)}>Удалить</button> : <button disabled title="Требуются права admin">Удалить</button>}
                  </td>
                </tr>
            ))}
            </tbody>
          </table>
        </div>
      </div>
  );
}

// -------------------- Обёртка экспортируемого компонента --------------------
export default function App() {
  return (
      <AuthProvider>
        <AppInner />
      </AuthProvider>
  );
}
