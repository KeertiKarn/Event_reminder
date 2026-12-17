(() => {
  "use strict";

  const STORAGE_KEY = "event-reminders-v1";

  // ---------- Elements ----------
  const $ = (id) => document.getElementById(id);
  const form = $("eventForm");
  const els = {
    id: $("eventId"),
    title: $("title"),
    date: $("date"),
    time: $("time"),
    category: $("category"),
    remind: $("remind"),
    notes: $("notes"),
    saveBtn: $("saveBtn"),
    cancelEdit: $("cancelEdit"),
    formTitle: $("formTitle"),
    list: $("eventList"),
    empty: $("emptyState"),
    search: $("search"),
    toast: $("toast"),
    notifyBtn: $("notifyBtn"),
    clearDone: $("clearDone"),
    todayLabel: $("todayLabel"),
  };

  let events = load();
  let filter = "upcoming";

  // ---------- Storage ----------
  function load() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
    } catch {
      return [];
    }
  }
  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(events));
    } catch {
      showToast("Could not save – browser storage is unavailable.");
    }
  }

  // ---------- Helpers ----------
  const CATEGORY_ICONS = {
    Work: "💼", Personal: "🏠", Family: "👨‍👩‍👧", Health: "🩺", Study: "📚", Other: "⭐",
  };

  function toDateTime(ev) {
    // If no time given, treat as end of that day (23:59) so it's not "overdue" until the day passes
    const time = ev.time || "23:59";
    return new Date(`${ev.date}T${time}`);
  }

  function isSameDay(a, b) {
    return a.getFullYear() === b.getFullYear() &&
           a.getMonth() === b.getMonth() &&
           a.getDate() === b.getDate();
  }

  function statusOf(ev, now = new Date()) {
    if (ev.done) return "done";
    const when = toDateTime(ev);
    if (when < now) return "overdue";
    if (isSameDay(when, now)) return "today";
    return "upcoming";
  }

  function countdownText(ev, now = new Date()) {
    if (ev.done) return "Completed";
    const diff = toDateTime(ev) - now;
    const abs = Math.abs(diff);
    const mins = Math.floor(abs / 60000);
    const hrs = Math.floor(mins / 60);
    const days = Math.floor(hrs / 24);

    let text;
    if (days >= 1) text = `${days} day${days > 1 ? "s" : ""}`;
    else if (hrs >= 1) text = `${hrs} hr${hrs > 1 ? "s" : ""}`;
    else text = `${Math.max(mins, 1)} min`;

    return diff < 0 ? `${text} ago` : `in ${text}`;
  }

  function formatDate(ev) {
    const d = new Date(`${ev.date}T00:00`);
    const dateStr = d.toLocaleDateString(undefined, {
      weekday: "short", day: "numeric", month: "short", year: "numeric",
    });
    if (!ev.time) return dateStr;
    const t = new Date(`${ev.date}T${ev.time}`).toLocaleTimeString([], {
      hour: "2-digit", minute: "2-digit",
    });
    return `${dateStr} · ${t}`;
  }

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  let toastTimer;
  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.add("hidden"), 3500);
  }

  function todayISO() {
    const d = new Date();
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 10);
  }

  // ---------- Rendering ----------
  function render() {
    const now = new Date();
    const query = els.search.value.trim().toLowerCase();

    // Stats
    const counts = { upcoming: 0, today: 0, overdue: 0, done: 0 };
    events.forEach((ev) => {
      const s = statusOf(ev, now);
      if (s === "today") { counts.today++; counts.upcoming++; }
      else counts[s]++;
    });
    $("statUpcoming").textContent = counts.upcoming;
    $("statToday").textContent = counts.today;
    $("statOverdue").textContent = counts.overdue;
    $("statDone").textContent = counts.done;

    // Filter
    let visible = events.filter((ev) => {
      const s = statusOf(ev, now);
      const matchFilter =
        filter === "all" ||
        (filter === "upcoming" && (s === "upcoming" || s === "today")) ||
        filter === s;
      const matchSearch =
        !query ||
        ev.title.toLowerCase().includes(query) ||
        (ev.notes || "").toLowerCase().includes(query) ||
        ev.category.toLowerCase().includes(query);
      return matchFilter && matchSearch;
    });

    // Sort: soonest first (done/overdue: most recent first)
    visible.sort((a, b) => {
      const diff = toDateTime(a) - toDateTime(b);
      return filter === "done" || filter === "overdue" ? -diff : diff;
    });

    els.list.innerHTML = "";
    visible.forEach((ev) => els.list.appendChild(buildItem(ev, now)));
    els.empty.classList.toggle("hidden", visible.length > 0);
  }

  function buildItem(ev, now) {
    const status = statusOf(ev, now);
    const li = document.createElement("li");
    li.className = `event ${status}`;

    const check = document.createElement("input");
    check.type = "checkbox";
    check.checked = ev.done;
    check.title = "Mark as done";
    check.addEventListener("change", () => toggleDone(ev.id));

    const body = document.createElement("div");
    body.className = "event-body";

    const title = document.createElement("p");
    title.className = "event-title";
    title.textContent = `${CATEGORY_ICONS[ev.category] || "⭐"} ${ev.title}`;

    const badge = document.createElement("span");
    badge.className = "badge countdown";
    badge.textContent = countdownText(ev, now);
    title.appendChild(badge);

    const meta = document.createElement("div");
    meta.className = "event-meta";
    meta.textContent = `${formatDate(ev)} · ${ev.category}`;

    body.append(title, meta);

    if (ev.notes) {
      const notes = document.createElement("div");
      notes.className = "event-notes";
      notes.textContent = ev.notes;
      body.appendChild(notes);
    }

    const actions = document.createElement("div");
    actions.className = "event-actions";

    const editBtn = document.createElement("button");
    editBtn.className = "icon-btn";
    editBtn.title = "Edit";
    editBtn.textContent = "✏️";
    editBtn.addEventListener("click", () => startEdit(ev.id));

    const delBtn = document.createElement("button");
    delBtn.className = "icon-btn";
    delBtn.title = "Delete";
    delBtn.textContent = "🗑️";
    delBtn.addEventListener("click", () => removeEvent(ev.id));

    actions.append(editBtn, delBtn);
    li.append(check, body, actions);
    return li;
  }

  // ---------- Actions ----------
  function toggleDone(id) {
    const ev = events.find((e) => e.id === id);
    if (!ev) return;
    ev.done = !ev.done;
    save();
    render();
  }

  function removeEvent(id) {
    const ev = events.find((e) => e.id === id);
    if (!ev || !confirm(`Delete "${ev.title}"?`)) return;
    events = events.filter((e) => e.id !== id);
    save();
    render();
    showToast("Event deleted.");
  }

  function startEdit(id) {
    const ev = events.find((e) => e.id === id);
    if (!ev) return;
    els.id.value = ev.id;
    els.title.value = ev.title;
    els.date.value = ev.date;
    els.time.value = ev.time || "";
    els.category.value = ev.category;
    els.remind.value = String(ev.remind);
    els.notes.value = ev.notes || "";
    els.formTitle.textContent = "Edit event";
    els.saveBtn.textContent = "Save changes";
    els.cancelEdit.classList.remove("hidden");
    form.scrollIntoView({ behavior: "smooth", block: "center" });
    els.title.focus();
  }

  function resetForm() {
    form.reset();
    els.id.value = "";
    els.date.value = todayISO();
    els.formTitle.textContent = "Add an event";
    els.saveBtn.textContent = "Add event";
    els.cancelEdit.classList.add("hidden");
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const data = {
      title: els.title.value.trim(),
      date: els.date.value,
      time: els.time.value,
      category: els.category.value,
      remind: parseInt(els.remind.value, 10),
      notes: els.notes.value.trim(),
    };
    if (!data.title || !data.date) return;

    const editingId = els.id.value;
    if (editingId) {
      const ev = events.find((x) => x.id === editingId);
      Object.assign(ev, data, { notified: false });
      showToast("Event updated.");
    } else {
      events.push({ id: uid(), done: false, notified: false, ...data });
      showToast("Event added.");
    }
    save();
    resetForm();
    render();
  });

  els.cancelEdit.addEventListener("click", resetForm);
  els.search.addEventListener("input", render);

  document.querySelectorAll(".tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
      btn.classList.add("active");
      filter = btn.dataset.filter;
      render();
    });
  });

  els.clearDone.addEventListener("click", () => {
    const n = events.filter((e) => e.done).length;
    if (!n) return showToast("No completed events to clear.");
    if (!confirm(`Remove ${n} completed event(s)?`)) return;
    events = events.filter((e) => !e.done);
    save();
    render();
  });

  // ---------- Notifications / Reminders ----------
  function updateNotifyButton() {
    if (!("Notification" in window)) {
      els.notifyBtn.textContent = "🔕 Not supported";
      els.notifyBtn.disabled = true;
      return;
    }
    if (Notification.permission === "granted") {
      els.notifyBtn.textContent = "🔔 Notifications on";
    } else if (Notification.permission === "denied") {
      els.notifyBtn.textContent = "🔕 Notifications blocked";
    } else {
      els.notifyBtn.textContent = "🔔 Enable notifications";
    }
  }

  els.notifyBtn.addEventListener("click", async () => {
    if (!("Notification" in window)) return;
    if (Notification.permission === "denied") {
      showToast("Notifications are blocked. Enable them in your browser's site settings.");
      return;
    }
    await Notification.requestPermission();
    updateNotifyButton();
  });

  function checkReminders() {
    const now = new Date();
    let changed = false;

    events.forEach((ev) => {
      if (ev.done || ev.notified || ev.remind < 0) return;
      const triggerAt = new Date(toDateTime(ev).getTime() - ev.remind * 60000);
      // Events without a time remind at 9:00 AM on the day instead of 23:59
      if (!ev.time) {
        triggerAt.setTime(new Date(`${ev.date}T09:00`).getTime() - ev.remind * 60000);
      }
      const eventEnd = toDateTime(ev);

      if (now >= triggerAt && now <= new Date(eventEnd.getTime() + 60 * 60000)) {
        const msg = `${ev.title} – ${formatDate(ev)}`;
        showToast(`⏰ Reminder: ${msg}`);
        if ("Notification" in window && Notification.permission === "granted") {
          new Notification("⏰ Event reminder", { body: msg });
        }
        ev.notified = true;
        changed = true;
      }
    });

    if (changed) save();
  }

  // ---------- Init ----------
  els.todayLabel.textContent = new Date().toLocaleDateString(undefined, {
    weekday: "long", day: "numeric", month: "long", year: "numeric",
  });
  els.date.value = todayISO();
  updateNotifyButton();
  render();
  checkReminders();

  // Refresh countdowns and check reminders every 30 seconds
  setInterval(() => {
    render();
    checkReminders();
  }, 30000);
})();