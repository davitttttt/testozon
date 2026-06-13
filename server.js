import express from "express";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// Сколько комната собирает факты до показа (по умолчанию 5 минут).
// Можно переопределить через переменную окружения ROOM_DURATION_MS (удобно для тестов).
const ROOM_DURATION_MS = Number(process.env.ROOM_DURATION_MS) || 5 * 60 * 1000;

// In-memory хранилище комнат. Сбрасывается при перезапуске сервера — этого достаточно для теста.
// rooms: Map<roomId, { id, createdAt, revealAt, facts: Map<userId, { name, fact, at }> }>
const rooms = new Map();

function makeRoomId() {
  // Короткий, читаемый и достаточно уникальный id.
  return crypto.randomBytes(4).toString("hex");
}

function publicRoomState(room, { includeFacts }) {
  const now = Date.now();
  const remainingMs = Math.max(0, room.revealAt - now);
  const revealed = remainingMs === 0;
  const state = {
    id: room.id,
    createdAt: room.createdAt,
    revealAt: room.revealAt,
    durationMs: ROOM_DURATION_MS,
    remainingMs,
    revealed,
    factCount: room.facts.size,
  };
  // Факты отдаём только после момента показа — до этого они секретны.
  if (revealed && includeFacts) {
    state.facts = [...room.facts.values()]
      .sort((a, b) => a.at - b.at)
      .map(({ name, fact }) => ({ name, fact }));
  }
  return state;
}

// Создать новую БАМБАС комнату.
app.post("/api/rooms", (_req, res) => {
  const id = makeRoomId();
  const createdAt = Date.now();
  const room = {
    id,
    createdAt,
    revealAt: createdAt + ROOM_DURATION_MS,
    facts: new Map(),
  };
  rooms.set(id, room);
  res.status(201).json(publicRoomState(room, { includeFacts: false }));
});

// Получить состояние комнаты (опрашивается клиентом).
app.get("/api/rooms/:id", (req, res) => {
  const room = rooms.get(req.params.id);
  if (!room) return res.status(404).json({ error: "Комната не найдена" });
  res.json(publicRoomState(room, { includeFacts: true }));
});

// Отправить / обновить свой факт. Один факт на пользователя (по userId).
app.post("/api/rooms/:id/facts", (req, res) => {
  const room = rooms.get(req.params.id);
  if (!room) return res.status(404).json({ error: "Комната не найдена" });

  if (Date.now() >= room.revealAt) {
    return res.status(409).json({ error: "Время вышло — факты уже показаны" });
  }

  const { userId, name, fact } = req.body || {};
  if (!userId || typeof userId !== "string") {
    return res.status(400).json({ error: "Нужен userId" });
  }
  const trimmed = (fact || "").toString().trim();
  if (!trimmed) {
    return res.status(400).json({ error: "Факт не может быть пустым" });
  }
  if (trimmed.length > 500) {
    return res.status(400).json({ error: "Факт слишком длинный (макс. 500 символов)" });
  }

  room.facts.set(userId, {
    name: (name || "").toString().trim().slice(0, 40) || "Аноним",
    fact: trimmed,
    at: Date.now(),
  });

  res.json(publicRoomState(room, { includeFacts: false }));
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`OnlyFacts слушает порт ${PORT}`);
});
