from fastapi import FastAPI, Depends, HTTPException, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import OAuth2PasswordRequestForm, OAuth2PasswordBearer
from fastapi import Header
from fastapi.responses import StreamingResponse

from jose import jwt, JWTError
from passlib.context import CryptContext

from sqlalchemy import create_engine, Column, Integer, String, DateTime, Text
from sqlalchemy import text
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker, Session
from sqlalchemy.exc import IntegrityError
from pydantic import BaseModel
from typing import Optional, List
import datetime
import io
import openpyxl
import subprocess

#---------------- DB config --------------------
DATABASE_URL = "postgresql://neondb_owner:npg_ftBHYK5QDG1V@ep-still-shadow-agr02l70-pooler.c-2.eu-central-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require"
engine = create_engine(DATABASE_URL)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)
Base = declarative_base()

#---------------- FastAPI ----------------------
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
    username = Column(String, nullable=True)
    timestamp = Column(DateTime, default=datetime.datetime.utcnow)

class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True, index=True)
    username = Column(String, unique=True, nullable=False, index=True)
    password_hash = Column(String, nullable=False)
    role = Column(String, nullable=False, default="viewer")  # viewer | editor | admin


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
    username: Optional[str] = None
    timestamp: datetime.datetime
    class Config:
        orm_mode = True

class TokenOut(BaseModel):
    access_token: str
    token_type: str

class MeOut(BaseModel):
    username: str
    role: str

# ------------------ AUTH utils ------------------
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

def get_password_hash(password: str) -> str:
    return pwd_context.hash(password)

def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)

# JWT
SECRET_KEY = "replace_this_with_a_strong_secret_in_prod"
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 8 * 60  # опционально

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="token")

# ------------------ UTILS ------------------
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

def add_log(db: Session, action: str, client_id: Optional[int] = None, username: Optional[str] = None):
    log = Log(action=action, client_id=client_id, username=username)
    db.add(log)
    db.commit()

def sql_quote(v):
    if v is None or v == "":
        return "NULL"
    if isinstance(v, (int, float)):
        return str(v)
    # строка: экранируем одинарные кавычки
    s = str(v).replace("'", "''")
    return f"'{s}'"

# ------------------ AUTH DEPENDENCIES ------------------
def create_access_token(data: dict):
    to_encode = data.copy()
    # можно добавить exp: datetime.utcnow() + timedelta...
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)

def get_current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)):
    credentials_exception = HTTPException(status_code=401, detail="Неверный токен или отсутствует авторизация")
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        username: str = payload.get("sub")
        role: str = payload.get("role")
        if username is None or role is None:
            raise credentials_exception
    except JWTError:
        raise credentials_exception
    user = db.query(User).filter(User.username == username).first()
    if not user:
        raise credentials_exception
    return {"username": user.username, "role": user.role}

def require_role(min_roles: List[str]):
    # возвращает зависимость, которая проверяет роль
    def dependency(current_user: dict = Depends(get_current_user)):
        if current_user["role"] not in min_roles:
            raise HTTPException(status_code=403, detail="Нет прав")
        return current_user
    return dependency

# ------------------ AUTH ROUTES ------------------
@app.post("/token", response_model=TokenOut)
def login_for_token(form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    user = db.query(User).filter(User.username == form_data.username).first()
    if not user or not verify_password(form_data.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Неверные учетные данные")
    token_data = {"sub": user.username, "role": user.role}
    token = create_access_token(token_data)
    return {"access_token": token, "token_type": "bearer"}

@app.get("/me", response_model=MeOut)
def read_me(current_user: dict = Depends(get_current_user)):
    return {"username": current_user["username"], "role": current_user["role"]}

# ------------------ ROUTES ------------------
@app.get("/clients", response_model=List[ClientOut])
def get_clients(skip: int = 0, limit: int = 50, current_user: dict = Depends(get_current_user()),db: Session = Depends(get_db)):
    return db.query(Client).offset(skip).limit(limit).all()

@app.post("/clients", response_model=ClientOut)
def create_client(client: ClientCreate, db: Session = Depends(get_db), current_user: dict = Depends(require_role(["editor", "admin"]))):
    new_client = Client(**client.dict())
    db.add(new_client)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=400, detail="Клиент с таким номером уже существует")
    db.refresh(new_client)
    add_log(db, "Добавлен клиент", new_client.id, username=current_user["username"])
    return new_client

@app.patch("/clients/{client_id}", response_model=ClientOut)
def update_client(client_id: int, client: ClientUpdate, db: Session = Depends(get_db), current_user: dict = Depends(require_role(["editor", "admin"]))):
    db_client = db.query(Client).filter(Client.id == client_id).first()
    if not db_client:
        raise HTTPException(status_code=404, detail="Клиент не найден")
    for field, value in client.dict(exclude_unset=True).items():
        setattr(db_client, field, value)
    db.commit()
    db.refresh(db_client)
    add_log(db, "Обновлён клиент", db_client.id, username=current_user.get("username"))
    return db_client

@app.delete("/clients/{client_id}")
def delete_client(client_id: int, db: Session = Depends(get_db), current_user: dict = Depends(require_role(["admin"]))):
    db_client = db.query(Client).filter(Client.id == client_id).first()
    if not db_client:
        raise HTTPException(status_code=404, detail="Клиент не найден")
    db.delete(db_client)
    db.commit()
    add_log(db, "Удалён клиент", client_id, username=current_user.get("username"))
    return {"ok": True}

@app.get("/check/{phone}")
def check_phone(phone: str, db: Session = Depends(get_db), current_user: dict = Depends(get_current_user)):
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
def get_logs(db: Session = Depends(get_db), current_user: dict = Depends(require_role(["admin"]))):
    return db.query(Log).order_by(Log.timestamp.desc()).limit(100).all()

@app.get("/export")
def export_clients(db: Session = Depends(get_db), current_user: dict = Depends(get_current_user)):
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
def export_sql(db: Session = Depends(get_db), current_user: dict = Depends(get_current_user)):
    clients = db.query(Client).all()
    output = io.StringIO()

    # Создаём таблицу на клиентов
    output.write("""CREATE TABLE IF NOT EXISTS clients (
                                                           id INTEGER PRIMARY KEY,
                                                           name TEXT NOT NULL,
                                                           phone TEXT NOT NULL UNIQUE,
                                                           email TEXT,
                                                           telegram TEXT,
                                                           contact_person TEXT,
                                                           type TEXT,
                                                           niche TEXT,
                                                           source TEXT,
                                                           link TEXT,
                                                           comment TEXT,
                                                           status TEXT DEFAULT 'новый',
                                                           created_at TEXT
                    );\n\n""")

    # Формируем INSERT
    for c in clients:
        values = (
            c.id,
            c.name.replace("'", "''") if c.name else "",
            c.phone.replace("'", "''") if c.phone else "",
            c.email.replace("'", "''") if c.email else "",
            c.telegram.replace("'", "''") if c.telegram else "",
            c.contact_person.replace("'", "''") if c.contact_person else "",
            c.type.replace("'", "''") if c.type else "",
            c.niche.replace("'", "''") if c.niche else "",
            c.source.replace("'", "''") if c.source else "",
            c.link.replace("'", "''") if c.link else "",
            c.comment.replace("'", "''") if c.comment else "",
            c.status,
            c.created_at.isoformat() if c.created_at else ""
        )
        output.write(f"INSERT INTO clients VALUES ({', '.join([f'\"{v}\"' if isinstance(v, str) else str(v) for v in values])});\n")

        # ------------------ Таблица logs ------------------
        logs = db.query(Log).all()
        output.write("""
                     CREATE TABLE IF NOT EXISTS logs (
                                                         id INTEGER PRIMARY KEY,
                                                         action TEXT NOT NULL,
                                                         client_id INTEGER,
                                                         timestamp TEXT
                     );\n\n""")

        for l in logs:
            values = (
                l.id,
                l.action.replace("'", "''") if l.action else "",
                l.client_id if l.client_id else "NULL",
                l.timestamp.isoformat() if l.timestamp else ""
            )
            output.write(f"INSERT INTO logs VALUES ({', '.join([f'\"{v}\"' if isinstance(v, str) else str(v) for v in values])});\n")

        output.write("\n")

    output.seek(0)
    headers = {"Content-Disposition": "attachment; filename=crm_dump.sql"}
    return StreamingResponse(io.BytesIO(output.getvalue().encode("utf-8")),
                             media_type="application/sql",
                             headers=headers)

# ------------------ IMPORT SQL ------------------
@app.post("/import/sql")
def import_sql(file: UploadFile = File(...), db: Session = Depends(get_db), current_user: dict = Depends(require_role(["admin"]))):
    if not file.filename.endswith(".sql"):
        raise HTTPException(status_code=400, detail="Неверный формат файла, нужен .sql")

    content = file.file.read().decode("utf-8")
    try:
        # Очистка таблицы перед импортом
        db.execute(text("DELETE FROM clients"))
        db.execute(text("DELETE FROM logs"))
        db.commit()
        # Разбиваем файл на отдельные SQL-запросы по ;
        statements = [s.strip() for s in content.split(";") if s.strip()]
        for stmt in statements:
            db.execute(text(stmt))
        db.commit()
        return {"ok": True, "message": "Импорт SQL выполнен"}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Ошибка импорта SQL: {e}")