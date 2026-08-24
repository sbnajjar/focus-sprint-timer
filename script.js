const DURATIONS = { work: 25 * 60, short: 5 * 60, long: 15 * 60 };
const RING_CIRCUMFERENCE = 2 * Math.PI * 108;
const STORAGE_KEY = "focus-sprint-state-v1";

const todayStr = () => new Date().toISOString().slice(0, 10);

function loadState() {
  const raw = localStorage.getItem(STORAGE_KEY);
  const defaults = {
    tasks: [],
    selectedTaskId: null,
    sessionsToday: 0,
    sessionsDate: todayStr(),
    streak: 0,
    lastStreakDate: null,
    focusMinutes: 0,
  };
  if (!raw) return defaults;
  try {
    const parsed = JSON.parse(raw);
    if (parsed.sessionsDate !== todayStr()) {
      parsed.sessionsToday = 0;
      parsed.sessionsDate = todayStr();
    }
    return { ...defaults, ...parsed };
  } catch {
    return defaults;
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

let state = loadState();

let mode = "work";
let secondsLeft = DURATIONS.work;
let running = false;
let intervalId = null;

const timeDisplay = document.getElementById("timeDisplay");
const ringProgress = document.getElementById("ringProgress");
const startBtn = document.getElementById("startBtn");
const resetBtn = document.getElementById("resetBtn");
const skipBtn = document.getElementById("skipBtn");
const modeSwitch = document.getElementById("modeSwitch");
const currentTaskLabel = document.getElementById("currentTaskLabel");
const sessionsTodayEl = document.getElementById("sessionsToday");
const currentStreakEl = document.getElementById("currentStreak");
const focusMinutesEl = document.getElementById("focusMinutes");
const taskForm = document.getElementById("taskForm");
const taskInput = document.getElementById("taskInput");
const taskList = document.getElementById("taskList");
const toast = document.getElementById("toast");

ringProgress.style.strokeDasharray = RING_CIRCUMFERENCE;

function formatTime(s) {
  const m = Math.floor(s / 60).toString().padStart(2, "0");
  const sec = Math.floor(s % 60).toString().padStart(2, "0");
  return `${m}:${sec}`;
}

function updateRing() {
  const total = DURATIONS[mode];
  const fraction = secondsLeft / total;
  ringProgress.style.strokeDashoffset = RING_CIRCUMFERENCE * (1 - fraction);
  const colors = { work: "#ff8a5c", short: "#6ee7b7", long: "#93c5fd" };
  ringProgress.style.stroke = colors[mode];
}

function render() {
  timeDisplay.textContent = formatTime(secondsLeft);
  updateRing();
  startBtn.textContent = running ? "Pause" : "Start";
  sessionsTodayEl.textContent = state.sessionsToday;
  currentStreakEl.textContent = state.streak;
  focusMinutesEl.textContent = state.focusMinutes;

  const task = state.tasks.find((t) => t.id === state.selectedTaskId);
  currentTaskLabel.textContent = task ? task.label : "No task selected";

  renderTasks();
}

function renderTasks() {
  taskList.innerHTML = "";
  if (state.tasks.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = "Add a task to focus on.";
    taskList.appendChild(empty);
    return;
  }
  for (const task of state.tasks) {
    const li = document.createElement("li");
    li.className = "task-item" + (task.done ? " done" : "") + (task.id === state.selectedTaskId ? " selected" : "");
    li.dataset.id = task.id;

    const checkbox = document.createElement("div");
    checkbox.className = "checkbox";
    checkbox.textContent = task.done ? "✓" : "";
    checkbox.addEventListener("click", (e) => {
      e.stopPropagation();
      task.done = !task.done;
      saveState();
      render();
    });

    const label = document.createElement("div");
    label.className = "label";
    label.textContent = task.label;

    const pomoCount = document.createElement("div");
    pomoCount.className = "pomo-count";
    pomoCount.textContent = task.pomodoros ? `🍅 ${task.pomodoros}` : "";

    const deleteBtn = document.createElement("button");
    deleteBtn.className = "delete-btn";
    deleteBtn.textContent = "✕";
    deleteBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      state.tasks = state.tasks.filter((t) => t.id !== task.id);
      if (state.selectedTaskId === task.id) state.selectedTaskId = null;
      saveState();
      render();
    });

    li.addEventListener("click", () => {
      state.selectedTaskId = task.id;
      saveState();
      render();
    });

    li.append(checkbox, label, pomoCount, deleteBtn);
    taskList.appendChild(li);
  }
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 3200);
}

function beep() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = "sine";
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
    osc.start();
    osc.stop(ctx.currentTime + 0.6);
  } catch {
    // audio not available
  }
}

function bumpStreak() {
  const today = todayStr();
  if (state.lastStreakDate === today) return;
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  state.streak = state.lastStreakDate === yesterday ? state.streak + 1 : 1;
  state.lastStreakDate = today;
}

function completeSession() {
  running = false;
  clearInterval(intervalId);

  if (mode === "work") {
    state.sessionsToday += 1;
    state.focusMinutes += Math.round(DURATIONS.work / 60);
    bumpStreak();
    const task = state.tasks.find((t) => t.id === state.selectedTaskId);
    if (task) task.pomodoros = (task.pomodoros || 0) + 1;
    showToast("Nice work! Time for a break.");
    switchMode(state.sessionsToday % 4 === 0 ? "long" : "short", false);
  } else {
    showToast("Break's over. Ready to focus?");
    switchMode("work", false);
  }
  beep();
  saveState();
  render();
}

function tick() {
  secondsLeft -= 1;
  if (secondsLeft <= 0) {
    completeSession();
    return;
  }
  render();
}

function switchMode(newMode, resetRunning = true) {
  mode = newMode;
  secondsLeft = DURATIONS[mode];
  if (resetRunning) {
    running = false;
    clearInterval(intervalId);
  }
  for (const btn of modeSwitch.querySelectorAll(".mode-btn")) {
    btn.classList.toggle("active", btn.dataset.mode === mode);
  }
  render();
}

function toggleStart() {
  running = !running;
  if (running) {
    intervalId = setInterval(tick, 1000);
  } else {
    clearInterval(intervalId);
  }
  render();
}

startBtn.addEventListener("click", toggleStart);

resetBtn.addEventListener("click", () => {
  running = false;
  clearInterval(intervalId);
  secondsLeft = DURATIONS[mode];
  render();
});

skipBtn.addEventListener("click", () => {
  clearInterval(intervalId);
  completeSession();
});

modeSwitch.addEventListener("click", (e) => {
  const btn = e.target.closest(".mode-btn");
  if (!btn) return;
  switchMode(btn.dataset.mode);
});

taskForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const label = taskInput.value.trim();
  if (!label) return;
  const task = { id: crypto.randomUUID(), label, done: false, pomodoros: 0 };
  state.tasks.push(task);
  if (!state.selectedTaskId) state.selectedTaskId = task.id;
  taskInput.value = "";
  saveState();
  render();
});

render();
