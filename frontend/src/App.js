import React, { useState, useEffect } from "react";
import "./App.css";

const API_BASE = process.env.REACT_APP_API_BASE || "https://fotur-crm.onrender.com";

function App() {
  const [clients, setClients] = useState([]);
  const [searchPhone, setSearchPhone] = useState("");
  const [foundClient, setFoundClient] = useState(null);
  const [sortOrder, setSortOrder] = useState("asc");
  const [statusFilter, setStatusFilter] = useState("all");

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
    status: "новый"
  });
  const [editingClient, setEditingClient] = useState(null);

  useEffect(() => {
    loadClients();
  }, []);

  // Универсальная проверка ответа
  async function parseResponse(res) {
    const text = await res.text();
    try {
      return text ? JSON.parse(text) : null;
    } catch {
      return text;
    }
  }

  const loadClients = async () => {
    try {
      const res = await fetch(`${API_BASE}/clients`);
      if (!res.ok) {
        const err = await parseResponse(res);
        throw new Error(err.detail || "Ошибка загрузки клиентов");
      }
      const data = await res.json();
      setClients(data);
    } catch (err) {
      console.error("Ошибка загрузки клиентов:", err);
      alert("Ошибка загрузки клиентов. Посмотри в консоль.");
    }
  };

  // Нормализация телефона: оставляем только цифры и + если есть
  const normalizePhone = (phone) => {
    if (!phone) return "";
    return phone.replace(/[^\d+]/g, "");
  };

  // 🔹 Проверка по номеру
  const handleSearchPhone = async () => {
    if (!searchPhone.trim()) {
      alert("Введите телефон для поиска");
      return;
    }
    const phone = normalizePhone(searchPhone);
    try {
      const res = await fetch(`${API_BASE}/check/${encodeURIComponent(phone)}`);
      if (!res.ok) {
        const err = await parseResponse(res);
        throw new Error(err.detail || "Ошибка проверки номера");
      }
      const data = await res.json();
      if (data.exists) {
        setFoundClient(data.client);
      } else {
        setFoundClient(null);
        alert("Клиент с таким номером не найден. Можно добавить новый.");
        setNewClient(prev => ({ ...prev, phone }));
      }
    } catch (err) {
      console.error("Ошибка проверки номера:", err);
      alert(err.message || "Ошибка проверки номера");
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    if (editingClient) {
      setEditingClient({ ...editingClient, [name]: value });
    } else {
      setNewClient({ ...newClient, [name]: value });
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Точно удалить клиента?")) return;
    try {
      const res = await fetch(`${API_BASE}/clients/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const err = await parseResponse(res);
        throw new Error(err.detail || "Ошибка при удалении");
      }
      await loadClients();
    } catch (err) {
      console.error("Ошибка удаления клиента:", err);
      alert(err.message || "Не удалось удалить клиента");
    }
  };

  const handleAddClient = async () => {
    // Простая валидация
    if (!newClient.phone || !newClient.phone.trim()) {
      alert("Телефон обязателен");
      return;
    }
    const payload = { ...newClient, phone: normalizePhone(newClient.phone) };

    try {
      const res = await fetch(`${API_BASE}/clients`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await parseResponse(res);
        throw new Error(err.detail || "Ошибка при добавлении клиента");
      }
      await loadClients();
      setNewClient({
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
        status: "новый"
      });
      alert("Клиент добавлен");
    } catch (err) {
      console.error("Ошибка добавления клиента:", err);
      alert(err.message || "Не удалось добавить клиента");
    }
  };

  const handleEditClient = (client) => {
    setEditingClient({ ...client }); // делаем копию
  };

  const handleSaveEdit = async () => {
    if (!editingClient) return;
    const payload = { ...editingClient, phone: normalizePhone(editingClient.phone) };
    try {
      const res = await fetch(`${API_BASE}/clients/${editingClient.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await parseResponse(res);
        throw new Error(err.detail || "Ошибка при сохранении");
      }
      setEditingClient(null);
      await loadClients();
      alert("Изменения сохранены");
    } catch (err) {
      console.error("Ошибка при сохранении:", err);
      alert(err.message || "Не удалось сохранить изменения");
    }
  };

  const handleStatusChange = async (id, status) => {
    const client = clients.find(c => c.id === id);
    if (!client) return;
    const updatedClient = { ...client, status };
    try {
      const res = await fetch(`${API_BASE}/clients/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updatedClient),
      });
      if (!res.ok) {
        const err = await parseResponse(res);
        throw new Error(err.detail || "Ошибка изменения статуса");
      }
      await loadClients();
    } catch (err) {
      console.error("Ошибка изменения статуса:", err);
      alert(err.message || "Не удалось изменить статус");
    }
  };

  // сортировка и фильтрация
  const filteredClients = [...clients]
    .filter((c) => (statusFilter === "all" ? true : c.status === statusFilter))
    .sort((a, b) =>
      sortOrder === "asc" ? a.id - b.id : b.id - a.id
    );

  return (
    <div className="container">
      <h1>CRM система</h1>

      {/* 🔹 Поиск по номеру */}
      <div className="form">
        <h3>Проверка номера</h3>
        <input
          type="text"
          placeholder="Введите телефон"
          value={searchPhone}
          onChange={(e) => setSearchPhone(e.target.value)}
        />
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

      {/* Добавление нового клиента */}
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

      {/* Редактирование клиента */}
      {editingClient && (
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

      {/* Панель фильтров */}
      <div style={{ marginBottom: "15px" }}>
        <label>
          Сортировка по ID:{" "}
          <select value={sortOrder} onChange={(e) => setSortOrder(e.target.value)}>
            <option value="asc">По возрастанию</option>
            <option value="desc">По убыванию</option>
          </select>
        </label>

        <label style={{ marginLeft: "20px" }}>
          Фильтр по статусу:{" "}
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
                <select
                  value={c.status}
                  onChange={(e) => handleStatusChange(c.id, e.target.value)}
                >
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
                <button className="edit" onClick={() => handleEditClient(c)}>Редактировать</button>
                <button className="delete" onClick={() => handleDelete(c.id)}>Удалить</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default App;
