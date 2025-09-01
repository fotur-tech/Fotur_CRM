from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from sqlalchemy import create_engine, Column, Integer, String, DateTime, Text
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker, Session
from sqlalchemy.exc import IntegrityError
from pydantic import BaseModel
from typing import Optional, List
import datetime
import io
import openpyxl
import subprocess
from fastapi import UploadFile, File

DATABASE_URL = "sqlite:///./crm.db"
engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)
Base = declarative_base()

app = FastAPI()

# Разрешим фронту подключаться
app.add_middleware(
    CORSMiddleware,
    allow_origins=["https://fotur-crm.vercel.app"],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["*"],
)

# ------------------ MODELS ------------------
class Client(Base):
    __tablename__ = "clients"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    phone = Column(String, unique=True, index=True, nullable=False)
    email = Column(String, nullable=True)
    telegram = Column(String, nullable=True)
    contact_person = Column(String, nullable=True)
    type = Column(String, nullable=True)
    niche = Column(String, nullable=True)
    source = Column(String, nullable=True)
    link = Column(String, nullable=True)
    comment = Column(Text, nullable=True)
    status = Column(String, default="новый")
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

class Log(Base):
    __tablename__ = "logs"
    id = Column(Integer, primary_key=True, index=True)
    action = Column(String, nullable=False)
    client_id = Column(Integer, nullable=True)
    timestamp = Column(DateTime, default=datetime.datetime.utcnow)

Base.metadata.create_all(bind=engine)

# ------------------ SCHEMAS ------------------
class ClientBase(BaseModel):
    name: str
    phone: str
    email: Optional[str] = None
    telegram: Optional[str] = None
    contact_person: Optional[str] = None
    type: Optional[str] = None
    niche: Optional[str] = None
    source: Optional[str] = None
    link: Optional[str] = None
    comment: Optional[str] = None
    status: Optional[str] = "новый"

class ClientCreate(ClientBase):
    pass

class ClientUpdate(BaseModel):
    name: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None
    telegram: Optional[str] = None
    contact_person: Optional[str] = None
    type: Optional[str] = None
    niche: Optional[str] = None
    source: Optional[str] = None
    link: Optional[str] = None
    comment: Optional[str] = None
    status: Optional[str] = None

class ClientOut(ClientBase):
    id: int
    created_at: datetime.datetime
    class Config:
        orm_mode = True

class LogOut(BaseModel):
    id: int
    action: str
    client_id: Optional[int]
    timestamp: datetime.datetime
    class Config:
        orm_mode = True

# ------------------ UTILS ------------------
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

def add_log(db: Session, action: str, client_id: Optional[int] = None):
    log = Log(action=action, client_id=client_id)
    db.add(log)
    db.commit()

# ------------------ ROUTES ------------------
@app.get("/clients", response_model=List[ClientOut])
def get_clients(skip: int = 0, limit: int = 50, db: Session = Depends(get_db)):
    return db.query(Client).offset(skip).limit(limit).all()

@app.post("/clients", response_model=ClientOut)
def create_client(client: ClientCreate, db: Session = Depends(get_db)):
    new_client = Client(**client.dict())
    db.add(new_client)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=400, detail="Клиент с таким номером уже существует")
    db.refresh(new_client)
    add_log(db, "Добавлен клиент", new_client.id)
    return new_client

@app.patch("/clients/{client_id}", response_model=ClientOut)
def update_client(client_id: int, client: ClientUpdate, db: Session = Depends(get_db)):
    db_client = db.query(Client).filter(Client.id == client_id).first()
    if not db_client:
        raise HTTPException(status_code=404, detail="Клиент не найден")
    for field, value in client.dict(exclude_unset=True).items():
        setattr(db_client, field, value)
    db.commit()
    db.refresh(db_client)
    add_log(db, "Обновлён клиент", db_client.id)
    return db_client

@app.delete("/clients/{client_id}")
def delete_client(client_id: int, db: Session = Depends(get_db)):
    db_client = db.query(Client).filter(Client.id == client_id).first()
    if not db_client:
        raise HTTPException(status_code=404, detail="Клиент не найден")
    db.delete(db_client)
    db.commit()
    add_log(db, "Удалён клиент", client_id)
    return {"ok": True}

@app.get("/check/{phone}")
def check_phone(phone: str, db: Session = Depends(get_db)):
    client = db.query(Client).filter(Client.phone == phone).first()
    if client:
        return {
            "exists": True,
            "client": {
                "id": client.id,
                "name": client.name,
                "phone": client.phone,
                "email": client.email,
                "telegram": client.telegram,
                "contact_person": client.contact_person,
                "type": client.type,
                "niche": client.niche,
                "source": client.source,
                "link": client.link,
                "comment": client.comment,
                "status": client.status,
                "created_at": client.created_at.isoformat() if client.created_at else None
            }
        }
    return {"exists": False}

@app.get("/logs", response_model=List[LogOut])
def get_logs(db: Session = Depends(get_db)):
    return db.query(Log).order_by(Log.timestamp.desc()).limit(100).all()

@app.get("/export")
def export_clients(db: Session = Depends(get_db)):
    clients = db.query(Client).all()
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.append(["ID","Название","Телефон","Email","Telegram","Лицо","Тип","Ниша","Источник","Ссылка","Комментарий","Статус","Создано"])
    for c in clients:
        ws.append([c.id, c.name, c.phone, c.email, c.telegram, c.contact_person,
                   c.type, c.niche, c.source, c.link, c.comment, c.status,
                   c.created_at.isoformat() if c.created_at else None])
    stream = io.BytesIO()
    wb.save(stream)
    stream.seek(0)
    headers = {"Content-Disposition": "attachment; filename=clients.xlsx"}
    return StreamingResponse(stream,
                             media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                             headers=headers)

# ------------------ EXPORT SQL ------------------
@app.get("/export/sql")
def export_sql():
    """
    Экспорт всей базы SQLite в .sql
    """
    stream = io.BytesIO()
    try:
        # Используем sqlite3 для дампа базы
        result = subprocess.run(
            ["sqlite3", "crm.db", ".dump"],
            capture_output=True,
            text=True,
            check=True
        )
        stream.write(result.stdout.encode("utf-8"))
        stream.seek(0)
        headers = {"Content-Disposition": "attachment; filename=crm_dump.sql"}
        return StreamingResponse(stream, media_type="application/sql", headers=headers)
    except subprocess.CalledProcessError as e:
        raise HTTPException(status_code=500, detail=f"Ошибка экспорта SQL: {e}")

# ------------------ IMPORT SQL ------------------
@app.post("/import/sql")
def import_sql(file: UploadFile = File(...)):
    """
    Импорт базы из .sql файла
    """
    if not file.filename.endswith(".sql"):
        raise HTTPException(status_code=400, detail="Неверный формат файла, нужен .sql")

    try:
        content = file.file.read().decode("utf-8")
        with open("crm.db", "w", encoding="utf-8") as f:
            f.write("")  # Очистка текущей БД
        process = subprocess.run(
            ["sqlite3", "crm.db"],
            input=content,
            text=True,
            check=True
        )
        return {"ok": True, "message": "Импорт SQL выполнен"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Ошибка импорта SQL: {e}")