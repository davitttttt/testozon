// ---- Постоянный идентификатор пользователя (чтобы один человек = один факт) ----
function getUserId() {
  let id = localStorage.getItem("onlyfacts_uid");
  if (!id) {
    id = (crypto.randomUUID && crypto.randomUUID()) ||
      Date.now().toString(36) + Math.random().toString(36).slice(2);
    localStorage.setItem("onlyfacts_uid", id);
  }
  return id;
}
const userId = getUserId();

// ---- Элементы ----
const $ = (id) => document.getElementById(id);
const homeScreen = $("home");
const roomScreen = $("room");
const createBtn = $("createBtn");
const shareLink = $("shareLink");
const copyBtn = $("copyBtn");
const timerEl = $("timer");
const statusEl = $("status");
const writeArea = $("writeArea");
const nameInput = $("nameInput");
const factInput = $("factInput");
const submitBtn = $("submitBtn");
const myFactNote = $("myFactNote");
const resultsArea = $("resultsArea");
const factsList = $("factsList");

let pollTimer = null;
let mySubmitted = false;

// ---- Маршрутизация по ?room=ID ----
function currentRoomId() {
  return new URLSearchParams(location.search).get("room");
}

function go(roomId) {
  const url = new URL(location.href);
  if (roomId) url.searchParams.set("room", roomId);
  else url.searchParams.delete("room");
  history.pushState({}, "", url);
  render();
}

// ---- Создание комнаты ----
createBtn.addEventListener("click", async () => {
  createBtn.disabled = true;
  createBtn.textContent = "Создаём...";
  try {
    const res = await fetch("/api/rooms", { method: "POST" });
    const room = await res.json();
    go(room.id);
  } catch {
    createBtn.disabled = false;
    createBtn.textContent = "Создать БАМБАС комнату";
    alert("Не удалось создать комнату. Попробуй ещё раз.");
  }
});

// ---- Копирование ссылки ----
copyBtn.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(shareLink.value);
    copyBtn.textContent = "Скопировано!";
    setTimeout(() => (copyBtn.textContent = "Копировать"), 1500);
  } catch {
    shareLink.select();
    document.execCommand("copy");
  }
});

// ---- Отправка факта ----
submitBtn.addEventListener("click", async () => {
  const fact = factInput.value.trim();
  if (!fact) {
    factInput.focus();
    return;
  }
  submitBtn.disabled = true;
  try {
    const res = await fetch(`/api/rooms/${currentRoomId()}/facts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, name: nameInput.value, fact }),
    });
    if (!res.ok) {
      const { error } = await res.json().catch(() => ({}));
      throw new Error(error || "Ошибка");
    }
    mySubmitted = true;
    myFactNote.textContent = "✅ Твой факт принят. Его можно изменить до конца таймера.";
    myFactNote.classList.remove("hidden");
    submitBtn.textContent = "Обновить мой факт";
  } catch (e) {
    alert(e.message || "Не удалось отправить факт.");
  } finally {
    submitBtn.disabled = false;
  }
});

// ---- Опрос состояния комнаты ----
async function poll() {
  const roomId = currentRoomId();
  if (!roomId) return;
  try {
    const res = await fetch(`/api/rooms/${roomId}`);
    if (res.status === 404) {
      stopPoll();
      statusEl.textContent = "Комната не найдена или истекла. Создай новую.";
      timerEl.textContent = "--:--";
      writeArea.classList.add("hidden");
      return;
    }
    const room = await res.json();
    updateRoom(room);
  } catch {
    /* временная сетевая ошибка — попробуем на следующем тике */
  }
}

function formatTime(ms) {
  const total = Math.ceil(ms / 1000);
  const m = String(Math.floor(total / 60)).padStart(2, "0");
  const s = String(total % 60).padStart(2, "0");
  return `${m}:${s}`;
}

function updateRoom(room) {
  if (room.revealed) {
    timerEl.textContent = "00:00";
    statusEl.textContent = `Время вышло! Фактов собрано: ${room.factCount}`;
    writeArea.classList.add("hidden");
    showResults(room.facts || []);
  } else {
    timerEl.textContent = formatTime(room.remainingMs);
    statusEl.textContent = `Фактов уже отправлено: ${room.factCount}. Пиши свой, пока есть время!`;
    writeArea.classList.remove("hidden");
    resultsArea.classList.add("hidden");
  }
}

function showResults(facts) {
  resultsArea.classList.remove("hidden");
  factsList.innerHTML = "";
  if (!facts.length) {
    const li = document.createElement("li");
    li.className = "empty";
    li.textContent = "Никто не написал ни одного факта 😢";
    factsList.appendChild(li);
    return;
  }
  for (const f of facts) {
    const li = document.createElement("li");
    const name = document.createElement("div");
    name.className = "fact-name";
    name.textContent = f.name || "Аноним";
    const text = document.createElement("div");
    text.className = "fact-text";
    text.textContent = f.fact;
    li.appendChild(name);
    li.appendChild(text);
    factsList.appendChild(li);
  }
}

function startPoll() {
  stopPoll();
  poll();
  pollTimer = setInterval(poll, 1500);
}
function stopPoll() {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = null;
}

// ---- Рендер нужного экрана ----
function render() {
  const roomId = currentRoomId();
  if (roomId) {
    homeScreen.classList.add("hidden");
    roomScreen.classList.remove("hidden");
    shareLink.value = location.href;
    startPoll();
  } else {
    stopPoll();
    roomScreen.classList.add("hidden");
    homeScreen.classList.remove("hidden");
    createBtn.disabled = false;
    createBtn.textContent = "Создать БАМБАС комнату";
  }
}

window.addEventListener("popstate", render);
render();
