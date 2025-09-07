import React, { useState, useEffect } from "react";
import "./App.css";

function App() {
  const [clients, setClients] = useState([]);
  const [searchPhone, setSearchPhone] = useState(""); // поле для поиска
  const [foundClient, setFoundClient] = useState(null); // найденный клиент
  const [sortOrder, setSortOrder] = useState("asc"); // asc | desc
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
    status: "новый"
  });
  const [editingClient, setEditingClient] = useState(null);

  useEffect(() => {
    loadClients();
  }, []);

  const loadClients = () => {
    fetch("https://fotur-crm.onrender.com/clients")
      .then((res) => res.json())
      .then((data) => setClients(data));
  };

 // Проверка по номеру
  const handleSearchPhone = () => {
    if (!searchPhone) return;
    fetch(`https://fotur-crm.onrender.com/check/${searchPhone}`)
      .then((res) => res.json())
      .then((data) => {
        if (data.exists) {
        setFoundClient(data.client); // здесь сохраняем именно объект client
        } else {
        setFoundClient(null);
        alert("Клиент с таким номером не найден. Можно добавить новый.");
        setNewClient(prev => ({ ...prev, phone: searchPhone }));
        }
      });
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    if (editingClient) {
      setEditingClient({ ...editingClient, [name]: value });
    } else {
      setNewClient({ ...newClient, [name]: value });
    }
  };

  const handleDelete = (id) => {
  if (!window.confirm("Точно удалить клиента?")) return;
  fetch(`https://fotur-crm.onrender.com/clients/${id}`, {
    method: "DELETE",
  })
    .then((res) => {
      if (!res.ok) throw new Error("Ошибка при удалении");
      return res.json();
    })
    .then(() => loadClients()); // обновляем список
};

  const handleAddClient = () => {
    fetch("https://fotur-crm.onrender.com/clients", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newClient),
    })
      .then((res) => res.json())
      .then(() => {
        loadClients();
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
      });
  };

  const handleEditClient = (client) => {
    setEditingClient(client);
  };

  const handleSaveEdit = () => {
    fetch(`https://fotur-crm.onrender.com/clients/${editingClient.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(editingClient),
      mode: "cors"
    })
      .then((res) => res.json())
      .then(() => {
        setEditingClient(null);
        loadClients();
      });
  };

  const handleStatusChange = (id, status) => {
    const client = clients.find(c => c.id === id);
    if (!client) return;

    const updatedClient = { ...client, status };
    fetch(`https://fotur-crm.onrender.com/clients/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updatedClient),
    })
      .then(res => res.json())
      .then(() => loadClients());
  };

  // ------------------ Экспорт и импорт ------------------
  const downloadFile = (url, filename) => {
    fetch(url).then(res => res.blob()).then(blob => {
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = filename;
      link.click();
    });
  };

  const handleImportSQL = () => {
    if (!importFile) return alert("Выберите файл SQL для импорта");
    const formData = new FormData();
    formData.append("file", importFile);
    fetch("https://fotur-crm.onrender.com/import/sql", { method: "POST", body: formData })
        .then(res => res.json())
        .then(() => {
          alert("Импорт выполнен");
          loadClients();
        });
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

      {/* Поиск по номеру */}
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

      {/* Экспорт / Импорт */}
      <div className="form">
        <h3>Экспорт / Импорт</h3>
        <button onClick={() => downloadFile("https://fotur-crm.onrender.com/export", "clients.xlsx")}>Экспорт Excel</button>
        <button onClick={() => downloadFile("https://fotur-crm.onrender.com/export/sql", "crm_dump.sql")}>Экспорт SQL</button>
        <input type="file" accept=".sql" onChange={(e) => setImportFile(e.target.files[0])} />
        <button onClick={handleImportSQL}>Импорт SQL</button>
      </div>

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
    </div>
  );
}

export default App;
