// CYBER50 Calendar (Fixed Loader) + Password Lock (2026)
// If any error happens, it will show on the page instead of silently failing.

window.addEventListener("DOMContentLoaded", () => {
  try {
    const EDIT_PASSWORD = "2026";
    let isUnlocked = sessionStorage.getItem("calendar_unlocked") === "1";

    // ===== Helper: show errors on screen (so you don't need F12) =====
    function showError(msg) {
      const box = document.createElement("div");
      box.style.position = "fixed";
      box.style.left = "16px";
      box.style.bottom = "16px";
      box.style.right = "16px";
      box.style.background = "#fee2e2";
      box.style.border = "2px solid #991b1b";
      box.style.color = "#991b1b";
      box.style.padding = "12px 14px";
      box.style.borderRadius = "12px";
      box.style.fontWeight = "800";
      box.style.zIndex = "99999";
      box.style.fontSize = "13px";
      box.textContent = "Calendar Error: " + msg;
      document.body.appendChild(box);
    }

    // ===== Get elements safely =====
    function el(id) {
      const x = document.getElementById(id);
      if (!x) throw new Error(`Missing element id="${id}" in index.html`);
      return x;
    }

    const calendarEl = el("calendar");
    const monthTitleEl = el("monthTitle");
    const todayFullEl = el("todayFull");

    const prevBtn = el("prevBtn");
    const nextBtn = el("nextBtn");
    const prevYearBtn = el("prevYearBtn");
    const nextYearBtn = el("nextYearBtn");

    const gotoDateEl = el("gotoDate");
    const gotoBtn = el("gotoBtn");
    const searchBoxEl = el("searchBox");
    const searchBtn = el("searchBtn");

    const weekListEl = el("weekList");

    const modalOverlay = el("modalOverlay");
    const closeModalBtn = el("closeModal");
    const modalDateEl = el("modalDate");
    const modalDateSubEl = el("modalDateSub");
    const eventsListEl = el("eventsList");
    const eventInputEl = el("eventInput");
    const eventTimeEl = el("eventTime");
    const saveEventBtn = el("saveEventBtn");
    const cancelEditBtn = el("cancelEditBtn");

    let viewDate = new Date();
    let selectedKey = null;
    let editingEventId = null;

    function pad2(n) { return String(n).padStart(2, "0"); }
    function uid() { return `${Date.now()}_${Math.random().toString(16).slice(2)}`; }

    function keyFromDate(d) {
      return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
    }

    function parseKeyToDate(key) {
      const [y, m, d] = key.split("-").map(Number);
      return new Date(y, m - 1, d);
    }

    function fullDateString(d) {
      return d.toLocaleDateString("en-US", {
        weekday: "long",
        day: "2-digit",
        month: "long",
        year: "numeric",
      });
    }

    function monthTitle(d) {
      return d.toLocaleDateString("en-US", { month: "long", year: "numeric" });
    }

    function timeLabel(t) {
      return t ? t : "All day";
    }

    // ===== Password Lock =====
    function requireUnlock(actionText = "make changes") {
      if (isUnlocked) return true;

      const entered = prompt(`This calendar is locked.\nEnter password to ${actionText}:`);
      if (entered === null) return false;

      if (String(entered).trim() === EDIT_PASSWORD) {
        isUnlocked = true;
        sessionStorage.setItem("calendar_unlocked", "1");
        alert("✅ Unlocked. You can now add/edit/delete events.");
        return true;
      }

      alert("❌ Wrong password. View-only mode.");
      return false;
    }

    // ===== Storage =====
    function getStore() {
      const raw = JSON.parse(localStorage.getItem("calendar_events_v3") || "{}");
      for (const k of Object.keys(raw)) {
        raw[k] = (raw[k] || []).map(ev => ({
          id: ev.id || uid(),
          title: ev.title || "",
          time: ev.time || ""
        }));
      }
      localStorage.setItem("calendar_events_v3", JSON.stringify(raw));
      return raw;
    }

    function saveStore(obj) {
      localStorage.setItem("calendar_events_v3", JSON.stringify(obj));
    }

    function dateTimeFrom(key, timeStr) {
      const d = parseKeyToDate(key);
      if (!timeStr) { d.setHours(9, 0, 0, 0); return d; }
      const [hh, mm] = timeStr.split(":").map(Number);
      d.setHours(hh, mm, 0, 0);
      return d;
    }

    function formatWeekWhen(dt) {
      const day = dt.toLocaleDateString("en-US", { weekday: "short" });
      const dd = dt.toLocaleDateString("en-US", { day: "2-digit" });
      const mon = dt.toLocaleDateString("en-US", { month: "short" });
      const time = dt.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
      return `${day} ${dd} ${mon} • ${time}`;
    }

    function countdownText(target) {
      const now = new Date();
      let diff = target.getTime() - now.getTime();
      if (diff <= 0) return "Now";

      const totalMins = Math.floor(diff / 60000);
      const days = Math.floor(totalMins / (60 * 24));
      const hours = Math.floor((totalMins - days * 60 * 24) / 60);
      const mins = totalMins - days * 60 * 24 - hours * 60;

      if (days > 0) return `in ${days}d ${hours}h ${mins}m`;
      if (hours > 0) return `in ${hours}h ${mins}m`;
      return `in ${mins}m`;
    }

    // ===== Render Calendar =====
    function renderCalendar() {
      calendarEl.innerHTML = "";

      const year = viewDate.getFullYear();
      const month = viewDate.getMonth();

      monthTitleEl.textContent = monthTitle(viewDate);

      const today = new Date();
      todayFullEl.textContent = `Today: ${fullDateString(today)}`;

      const firstDayOfMonth = new Date(year, month, 1);
      const startWeekday = firstDayOfMonth.getDay();
      const gridStart = new Date(year, month, 1 - startWeekday);

      const store = getStore();

      for (let i = 0; i < 42; i++) {
        const cellDate = new Date(gridStart);
        cellDate.setDate(gridStart.getDate() + i);

        const isThisMonth = cellDate.getMonth() === month;
        const isToday =
          cellDate.getFullYear() === today.getFullYear() &&
          cellDate.getMonth() === today.getMonth() &&
          cellDate.getDate() === today.getDate();

        const key = keyFromDate(cellDate);
        const dayEvents = store[key] || [];

        const sorted = [...dayEvents].sort((a, b) => {
          const ta = a.time || "99:99";
          const tb = b.time || "99:99";
          return ta.localeCompare(tb);
        });

        const dayDiv = document.createElement("div");
        dayDiv.className = "day";
        if (!isThisMonth) dayDiv.classList.add("other-month");
        if (isToday) dayDiv.classList.add("today");

        const weekdayShort = cellDate.toLocaleDateString("en-US", { weekday: "short" });

        dayDiv.innerHTML = `
          <div class="topline">
            <div class="num">${cellDate.getDate()}</div>
            <div class="weekday">${weekdayShort}</div>
          </div>
        `;

        if (sorted.length > 0) {
          const badge = document.createElement("div");
          badge.className = "badge";
          badge.textContent = `${sorted.length} event${sorted.length > 1 ? "s" : ""}`;
          dayDiv.appendChild(badge);

          const showCount = Math.min(2, sorted.length);
          for (let e = 0; e < showCount; e++) {
            const chip = document.createElement("div");
            chip.className = "event-chip";
            chip.textContent = `${timeLabel(sorted[e].time)} — ${sorted[e].title}`;
            dayDiv.appendChild(chip);
          }

          if (sorted.length > 2) {
            const more = document.createElement("div");
            more.className = "event-more";
            more.textContent = `+${sorted.length - 2} more`;
            dayDiv.appendChild(more);
          }
        }

        dayDiv.addEventListener("click", () => openModalForDate(key));
        calendarEl.appendChild(dayDiv);
      }
    }

    // ===== Modal =====
    function openModalForDate(key) {
      selectedKey = key;
      const d = parseKeyToDate(key);

      modalDateEl.textContent = key;
      modalDateSubEl.textContent = fullDateString(d);

      resetEditMode();
      renderModalEvents();

      modalOverlay.classList.remove("hidden");
      eventInputEl.focus();
    }

    function closeModal() {
      modalOverlay.classList.add("hidden");
      selectedKey = null;
      resetEditMode();
    }

    function resetEditMode() {
      editingEventId = null;
      saveEventBtn.textContent = "Add";
      cancelEditBtn.classList.add("hidden");
      eventInputEl.value = "";
      eventTimeEl.value = "";
    }

    function renderModalEvents() {
      const store = getStore();
      const events = store[selectedKey] || [];

      const sorted = [...events].sort((a, b) => {
        const ta = a.time || "99:99";
        const tb = b.time || "99:99";
        return ta.localeCompare(tb);
      });

      eventsListEl.innerHTML = "";

      if (sorted.length === 0) {
        const empty = document.createElement("div");
        empty.className = "small-note";
        empty.textContent = "No events for this day yet.";
        eventsListEl.appendChild(empty);
        return;
      }

      sorted.forEach((ev) => {
        const row = document.createElement("div");
        row.className = "event-row";

        const t = document.createElement("div");
        t.className = "event-text";
        t.textContent = `${timeLabel(ev.time)} — ${ev.title}`;

        const actions = document.createElement("div");
        actions.className = "row-actions";

        const edit = document.createElement("button");
        edit.className = "edit-btn";
        edit.textContent = "Edit";
        edit.addEventListener("click", () => {
          if (!requireUnlock("edit events")) return;
          editingEventId = ev.id;
          eventInputEl.value = ev.title;
          eventTimeEl.value = ev.time || "";
          saveEventBtn.textContent = "Save";
          cancelEditBtn.classList.remove("hidden");
          eventInputEl.focus();
        });

        const del = document.createElement("button");
        del.className = "delete-btn";
        del.textContent = "Delete";
        del.addEventListener("click", () => {
          if (!requireUnlock("delete events")) return;

          const s = getStore();
          const arr = s[selectedKey] || [];
          s[selectedKey] = arr.filter(x => x.id !== ev.id);
          if (s[selectedKey].length === 0) delete s[selectedKey];
          saveStore(s);
          refreshAll();
        });

        actions.appendChild(edit);
        actions.appendChild(del);

        row.appendChild(t);
        row.appendChild(actions);
        eventsListEl.appendChild(row);
      });
    }

    function addOrSaveEvent() {
      if (!requireUnlock("add or edit events")) return;

      const title = eventInputEl.value.trim();
      const time = (eventTimeEl.value || "").trim();
      if (!title || !selectedKey) return;

      const store = getStore();
      const arr = store[selectedKey] || [];

      if (editingEventId) {
        const idx = arr.findIndex(x => x.id === editingEventId);
        if (idx >= 0) {
          arr[idx].title = title;
          arr[idx].time = time;
          store[selectedKey] = arr;
          saveStore(store);
        }
        resetEditMode();
      } else {
        arr.push({ id: uid(), title, time });
        store[selectedKey] = arr;
        saveStore(store);
        eventInputEl.value = "";
        eventTimeEl.value = "";
      }

      refreshAll();
    }

    // ===== Sidebar =====
    function getUpcomingWeekItems() {
      const store = getStore();
      const now = new Date();
      const limit = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

      const items = [];
      for (const key of Object.keys(store)) {
        const list = store[key] || [];
        for (const ev of list) {
          const dt = dateTimeFrom(key, ev.time);
          if (dt >= now && dt <= limit) {
            items.push({ key, id: ev.id, title: ev.title, time: ev.time || "", dt });
          }
        }
      }

      items.sort((a, b) => a.dt - b.dt);
      return items;
    }

    function renderSidebarWeek() {
      const items = getUpcomingWeekItems();
      weekListEl.innerHTML = "";

      if (items.length === 0) {
        const empty = document.createElement("div");
        empty.className = "week-empty";
        empty.textContent = "No upcoming events in the next 7 days.";
        weekListEl.appendChild(empty);
        return;
      }

      items.slice(0, 8).forEach((it) => {
        const card = document.createElement("div");
        card.className = "week-item";
        card.dataset.dt = it.dt.toISOString();
        card.dataset.key = it.key;

        const top = document.createElement("div");
        top.className = "week-top";

        const when = document.createElement("div");
        when.className = "week-when";
        when.textContent = formatWeekWhen(it.dt);

        const cd = document.createElement("div");
        cd.className = "week-countdown";
        cd.textContent = countdownText(it.dt);

        top.appendChild(when);
        top.appendChild(cd);

        const title = document.createElement("div");
        title.className = "week-title";
        title.textContent = `${timeLabel(it.time)} — ${it.title}`;

        card.appendChild(top);
        card.appendChild(title);

        card.addEventListener("click", () => {
          const d = parseKeyToDate(it.key);
          viewDate = new Date(d.getFullYear(), d.getMonth(), 1);
          renderCalendar();
          openModalForDate(it.key);
        });

        weekListEl.appendChild(card);
      });
    }

    function updateCountdownsOnly() {
      const cards = weekListEl.querySelectorAll(".week-item");
      cards.forEach((card) => {
        const iso = card.dataset.dt;
        if (!iso) return;
        const dt = new Date(iso);
        const cdEl = card.querySelector(".week-countdown");
        if (cdEl) cdEl.textContent = countdownText(dt);
      });
    }

    // ===== Go/Search =====
    function goToDateValue() {
      const v = gotoDateEl.value;
      if (!v) return;
      const d = parseKeyToDate(v);
      viewDate = new Date(d.getFullYear(), d.getMonth(), 1);
      renderCalendar();
      openModalForDate(v);
    }

    function findEventsByText() {
      const q = (searchBoxEl.value || "").trim().toLowerCase();
      if (!q) return;

      const store = getStore();
      const keys = Object.keys(store).sort();

      let foundKey = null;
      for (const k of keys) {
        const arr = store[k] || [];
        if (arr.some(e => String(e.title).toLowerCase().includes(q))) {
          foundKey = k;
          break;
        }
      }

      if (!foundKey) {
        alert("No matching events found.");
        return;
      }

      const d = parseKeyToDate(foundKey);
      viewDate = new Date(d.getFullYear(), d.getMonth(), 1);
      renderCalendar();
      openModalForDate(foundKey);
    }

    function refreshAll() {
      renderCalendar();
      renderSidebarWeek();
      if (selectedKey) renderModalEvents();
    }

    // ===== Events =====
    prevYearBtn.addEventListener("click", () => { viewDate.setFullYear(viewDate.getFullYear() - 1); renderCalendar(); });
    prevBtn.addEventListener("click", () => { viewDate.setMonth(viewDate.getMonth() - 1); renderCalendar(); });
    nextBtn.addEventListener("click", () => { viewDate.setMonth(viewDate.getMonth() + 1); renderCalendar(); });
    nextYearBtn.addEventListener("click", () => { viewDate.setFullYear(viewDate.getFullYear() + 1); renderCalendar(); });

    gotoBtn.addEventListener("click", goToDateValue);
    gotoDateEl.addEventListener("keydown", (e) => { if (e.key === "Enter") goToDateValue(); });

    searchBtn.addEventListener("click", findEventsByText);
    searchBoxEl.addEventListener("keydown", (e) => { if (e.key === "Enter") findEventsByText(); });

    closeModalBtn.addEventListener("click", closeModal);
    modalOverlay.addEventListener("click", (e) => { if (e.target === modalOverlay) closeModal(); });

    saveEventBtn.addEventListener("click", addOrSaveEvent);
    eventInputEl.addEventListener("keydown", (e) => { if (e.key === "Enter") addOrSaveEvent(); });

    cancelEditBtn.addEventListener("click", resetEditMode);

    // ===== Start =====
    refreshAll();
    setInterval(() => { renderSidebarWeek(); updateCountdownsOnly(); }, 60000);

  } catch (err) {
    // If anything fails, show it clearly
    const msg = (err && err.message) ? err.message : String(err);
    const box = document.createElement("div");
    box.style.position = "fixed";
    box.style.left = "16px";
    box.style.bottom = "16px";
    box.style.right = "16px";
    box.style.background = "#fee2e2";
    box.style.border = "2px solid #991b1b";
    box.style.color = "#991b1b";
    box.style.padding = "12px 14px";
    box.style.borderRadius = "12px";
    box.style.fontWeight = "800";
    box.style.zIndex = "99999";
    box.style.fontSize = "13px";
    box.textContent = "Calendar Error: " + msg;
    document.body.appendChild(box);
  }
});
