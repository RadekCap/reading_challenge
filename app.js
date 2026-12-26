"use strict";

const PEOPLE = ["Táta", "Máma", "Evča", "Jitka"];
const ACCOUNT_EMAILS = {
  "Táta": "tata@reading-challenge.example",
  "Máma": "mama@reading-challenge.example",
  "Evča": "evca@reading-challenge.example",
  "Jitka": "jitka@reading-challenge.example",
};
const DAYS = Array.from({ length: 7 }, (_, index) => `2026-12-${String(25 + index).padStart(2, "0")}`);
const dayFormatter = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Prague", year: "numeric", month: "2-digit", day: "2-digit" });
const STORAGE_KEY = "reading-challenge-2026-state";
const SESSION_KEY = "reading-challenge-2026-session";
const SELECTED_PERSON_KEY = "reading-challenge-2026-selected-person";
const config = window.CHALLENGE_CONFIG || {};
const configured = Boolean(config.supabaseUrl && config.supabasePublishableKey);
const baseUrl = configured ? config.supabaseUrl.replace(/\/+$/, "") : "";

const body = document.querySelector("#days-body");
const badge = document.querySelector("#mode-badge");
const authPanel = document.querySelector("#auth-panel");
const authForm = document.querySelector("#auth-form");
const signOutButton = document.querySelector("#sign-out");
const message = document.querySelector("#message");
let toastTimer;
let session = readJson(SESSION_KEY, null);
let values = readJson(STORAGE_KEY, {});
let pending = new Set();
let revision = 0;
let currentPerson = null;

function readJson(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

function saveValues() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(values));
}

function saveSession() {
  if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  else localStorage.removeItem(SESSION_KEY);
}

function keyFor(day, person) {
  return `${day}|${person}`;
}

function dateFor(day) {
  return new Date(`${day}T12:00:00`);
}

function todayKey() {
  const parts = Object.fromEntries(dayFormatter.formatToParts(new Date()).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function previousDayKey(day) {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

function editableDay(day, today = todayKey()) {
  return day === today || day === previousDayKey(today);
}

function editable(person) {
  return !configured || (Boolean(session && currentPerson === person) && navigator.onLine);
}

function buildTable() {
  const fragment = document.createDocumentFragment();
  for (const day of DAYS) {
    const date = dateFor(day);
    const row = document.createElement("tr");
    row.dataset.day = day;

    const heading = document.createElement("th");
    heading.scope = "row";
    const weekday = document.createElement("span");
    weekday.className = "day-name";
    weekday.textContent = new Intl.DateTimeFormat("cs-CZ", { weekday: "long" }).format(date);
    const numeric = document.createElement("span");
    numeric.className = "day-date";
    numeric.textContent = new Intl.DateTimeFormat("cs-CZ", { day: "numeric", month: "numeric" }).format(date);
    heading.append(weekday, numeric);
    row.append(heading);

    for (const person of PEOPLE) {
      const cell = document.createElement("td");
      const group = document.createElement("div");
      group.className = "choice-group";
      group.setAttribute("role", "group");
      group.setAttribute("aria-label", `${person}, ${weekday.textContent} ${numeric.textContent}`);
      for (const minutes of [15, 30]) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = `choice ${minutes === 30 ? "thirty" : "fifteen"}`;
        button.textContent = String(minutes);
        button.setAttribute("aria-label", `${person}, ${weekday.textContent} ${numeric.textContent}, ${minutes} minut`);
        button.dataset.day = day;
        button.dataset.person = person;
        button.dataset.minutes = String(minutes);
        button.addEventListener("click", handleChoice);
        group.append(button);
      }
      cell.append(group);
      row.append(cell);
    }
    fragment.append(row);
  }
  body.append(fragment);
}

function render() {
  const today = todayKey();
  for (const row of body.querySelectorAll("tr")) row.classList.toggle("today", row.dataset.day === today);
  for (const button of body.querySelectorAll(".choice")) {
    const current = Number(values[keyFor(button.dataset.day, button.dataset.person)] || 0);
    const selected = current === Number(button.dataset.minutes);
    button.classList.toggle("selected", selected);
    button.setAttribute("aria-pressed", String(selected));
    button.disabled = !editableDay(button.dataset.day, today) || !editable(button.dataset.person) || pending.has(keyFor(button.dataset.day, button.dataset.person));
  }

  let completed = 0;
  PEOPLE.forEach((person, index) => {
    const readings = DAYS.map(day => Number(values[keyFor(day, person)] || 0));
    const daysRead = readings.filter(minutes => minutes >= 15).length;
    const bonus = readings.filter(minutes => minutes === 30).length;
    completed += daysRead;
    document.querySelector(`#header-count-${index}`).textContent = `${daysRead} ze ${DAYS.length} dnů`;
    document.querySelector(`#total-${index}`).innerHTML = `${daysRead} / 7 <span class="bonus-count">${bonus} × 30 min</span>`;
  });
  document.querySelector("#total-completed").textContent = String(completed);

  badge.classList.toggle("local", !configured);
  badge.textContent = !configured ? "Jen na tomto zařízení" : !session ? "Čeká na přihlášení" : !currentPerson ? "Účet není přiřazen" : navigator.onLine ? `Můj sloupec: ${currentPerson}` : "Offline · jen prohlížení";
  authPanel.hidden = !configured || Boolean(session);
  signOutButton.hidden = !configured || !session;
}

function showMessage(text, error = false) {
  clearTimeout(toastTimer);
  message.textContent = text;
  message.classList.toggle("error", error);
  message.hidden = false;
  toastTimer = setTimeout(() => { message.hidden = true; }, 5500);
}

async function handleChoice(event) {
  const { day, person } = event.currentTarget.dataset;
  if (!editableDay(day) || !editable(person)) return;
  const selectedMinutes = Number(event.currentTarget.dataset.minutes);
  const key = keyFor(day, person);
  const previous = Number(values[key] || 0);
  const next = previous === selectedMinutes ? 0 : selectedMinutes;
  revision += 1;
  values[key] = next;
  saveValues();
  if (configured) pending.add(key);
  render();

  if (!configured) return;
  try {
    await apiFetch(`/rest/v1/reading_days?on_conflict=day,person`, {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({ day, person, minutes: next, updated_at: new Date().toISOString() }),
    });
  } catch (error) {
    values[key] = previous;
    saveValues();
    showMessage(`Změnu se nepodařilo uložit: ${error.message}`, true);
  } finally {
    pending.delete(key);
    render();
    loadRemote();
  }
}

async function refreshSession() {
  if (!session || session.expires_at > Date.now() + 60_000) return;
  const response = await fetch(`${baseUrl}/auth/v1/token?grant_type=refresh_token`, {
    method: "POST",
    headers: { apikey: config.supabasePublishableKey, "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: session.refresh_token }),
  });
  if (!response.ok) {
    revision += 1;
    session = null;
    currentPerson = null;
    values = {};
    saveSession();
    saveValues();
    render();
    throw new Error("Přihlášení vypršelo. Přihlaste se znovu.");
  }
  const result = await response.json();
  session = {
    access_token: result.access_token,
    refresh_token: result.refresh_token,
    expires_at: Date.now() + result.expires_in * 1000,
  };
  saveSession();
}

async function apiFetch(path, options = {}) {
  await refreshSession();
  const token = session?.access_token;
  if (!token) throw new Error("Nejdříve se přihlaste.");
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      apikey: config.supabasePublishableKey,
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...options.headers,
    },
  });
  if (!response.ok) {
    let detail = "";
    try { detail = (await response.json()).message || ""; } catch { /* no JSON response */ }
    throw new Error(detail || `Chyba serveru (${response.status}).`);
  }
  return response;
}

async function loadRemote() {
  if (!configured || !session || !currentPerson || !navigator.onLine || pending.size) return;
  const startedAtRevision = revision;
  try {
    const query = "?select=day,person,minutes&day=gte.2026-12-25&day=lte.2026-12-31";
    const response = await apiFetch(`/rest/v1/reading_days${query}`);
    const rows = await response.json();
    if (startedAtRevision !== revision) return;
    const next = {};
    for (const row of rows) {
      if (DAYS.includes(row.day) && PEOPLE.includes(row.person)) next[keyFor(row.day, row.person)] = row.minutes;
    }
    values = next;
    saveValues();
    render();
  } catch (error) {
    showMessage(`Načtení se nezdařilo: ${error.message}`, true);
  }
}

async function resolvePerson() {
  if (!configured || !session) return false;
  const startedAtRevision = revision;
  try {
    const response = await apiFetch("/rest/v1/rpc/my_person", { method: "POST", body: "{}" });
    const person = await response.json();
    if (startedAtRevision !== revision || !session) return false;
    currentPerson = PEOPLE.includes(person) ? person : null;
    if (!currentPerson) showMessage("Účet ještě není přiřazen ke jménu. Požádejte správce výzvy o přiřazení.", true);
  } catch (error) {
    if (startedAtRevision !== revision || !session) return false;
    currentPerson = null;
    showMessage(`Ověření účtu se nezdařilo: ${error.message}`, true);
  }
  render();
  return Boolean(currentPerson);
}

async function syncRemote() {
  if (!configured || !session || !navigator.onLine) return;
  if (!currentPerson && !(await resolvePerson())) return;
  await loadRemote();
}

async function signIn(event) {
  event.preventDefault();
  const button = authForm.querySelector("button");
  const person = authForm.elements.namedItem("person").value;
  const password = authForm.elements.namedItem("password").value;
  if (!ACCOUNT_EMAILS[person]) return;
  button.disabled = true;
  try {
    const response = await fetch(`${baseUrl}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: { apikey: config.supabasePublishableKey, "Content-Type": "application/json" },
      body: JSON.stringify({ email: ACCOUNT_EMAILS[person], password }),
    });
    if (!response.ok) {
      const result = await response.json().catch(() => ({}));
      throw new Error(result.msg || result.message || "Nesprávné jméno nebo heslo.");
    }
    const result = await response.json();
    session = {
      access_token: result.access_token,
      refresh_token: result.refresh_token,
      expires_at: Date.now() + result.expires_in * 1000,
    };
    saveSession();
    authForm.elements.namedItem("password").value = "";
    if (await resolvePerson()) {
      await loadRemote();
      showMessage("Přihlášení se podařilo.");
    }
  } catch (error) {
    showMessage(`Přihlášení se nezdařilo: ${error.message}`, true);
  } finally {
    button.disabled = false;
  }
}

async function signOut() {
  if (session && navigator.onLine) {
    fetch(`${baseUrl}/auth/v1/logout`, {
      method: "POST",
      headers: { apikey: config.supabasePublishableKey, Authorization: `Bearer ${session.access_token}` },
    }).catch(() => {});
  }
  revision += 1;
  session = null;
  currentPerson = null;
  values = {};
  saveSession();
  saveValues();
  render();
  showMessage("Odhlášeno.");
}

async function init() {
  buildTable();
  const personSelect = authForm.elements.namedItem("person");
  const selectedPerson = readJson(SELECTED_PERSON_KEY, null);
  if (PEOPLE.includes(selectedPerson)) personSelect.value = selectedPerson;
  personSelect.addEventListener("change", () => {
    if (PEOPLE.includes(personSelect.value)) {
      localStorage.setItem(SELECTED_PERSON_KEY, JSON.stringify(personSelect.value));
    }
  });
  if (configured && !session) {
    values = {};
    saveValues();
  }
  render();
  if (configured && session) {
    await syncRemote();
  }
  authForm.addEventListener("submit", signIn);
  signOutButton.addEventListener("click", signOut);
  window.addEventListener("online", () => { render(); syncRemote(); });
  window.addEventListener("offline", render);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { render(); syncRemote(); } });
  setInterval(() => { if (!document.hidden) { render(); syncRemote(); } }, 15_000);
  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    navigator.serviceWorker.register("./service-worker.js").catch(() => {});
  }
}

init();
