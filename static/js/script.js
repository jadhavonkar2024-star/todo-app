/**
 * TaskFlow — Smart To-Do List Frontend Controller
 * Communicates with the Flask + SQLite REST API for all persistent operations.
 */

(() => {
  "use strict";

  const THEME_STORAGE_KEY = "taskflow_theme";

  const state = {
    tasks: [],
    stats: {
      total: 0,
      completed: 0,
      pending: 0,
      overdue: 0,
      completion_percentage: 0,
      categories: {},
    },
    filters: {
      search: "",
      status: "all",
      priority: "all",
      category: "all",
      sortBy: "created_at",
      order: "desc",
    },
    pendingDeleteId: null,
  };

  // DOM References
  const elements = {
    sidebar: document.getElementById("sidebar"),
    sidebarBackdrop: document.getElementById("sidebar-backdrop"),
    openSidebarBtn: document.getElementById("open-sidebar-btn"),
    closeSidebarBtn: document.getElementById("close-sidebar-btn"),
    themeToggleBtn: document.getElementById("theme-toggle-btn"),
    themeIconSun: document.getElementById("theme-icon-sun"),
    themeIconMoon: document.getElementById("theme-icon-moon"),
    themeLabelText: document.getElementById("theme-label-text"),

    viewHeading: document.getElementById("view-heading"),
    currentDateText: document.getElementById("current-date-text"),
    sidebarNewTaskBtn: document.getElementById("sidebar-new-task-btn"),
    headerNewTaskBtn: document.getElementById("header-new-task-btn"),
    emptyCtaBtn: document.getElementById("empty-cta-btn"),

    statTotal: document.getElementById("stat-total"),
    statCompleted: document.getElementById("stat-completed"),
    statPending: document.getElementById("stat-pending"),
    statOverdue: document.getElementById("stat-overdue"),
    statPercentage: document.getElementById("stat-percentage"),
    progressTrack: document.getElementById("progress-track"),
    progressFill: document.getElementById("progress-fill"),
    progressCaption: document.getElementById("progress-caption"),

    navCountAll: document.getElementById("nav-count-all"),
    navCountPending: document.getElementById("nav-count-pending"),
    navCountCompleted: document.getElementById("nav-count-completed"),
    navCountOverdue: document.getElementById("nav-count-overdue"),

    searchInput: document.getElementById("search-input"),
    clearSearchBtn: document.getElementById("clear-search-btn"),
    statusFilter: document.getElementById("status-filter"),
    priorityFilter: document.getElementById("priority-filter"),
    sortSelect: document.getElementById("sort-select"),
    resetFiltersBtn: document.getElementById("reset-filters-btn"),

    resultsCount: document.getElementById("results-count"),
    activeFilterPill: document.getElementById("active-filter-pill"),
    taskList: document.getElementById("task-list"),
    emptyState: document.getElementById("empty-state"),
    emptyTitle: document.getElementById("empty-title"),
    emptySubtitle: document.getElementById("empty-subtitle"),

    taskModal: document.getElementById("task-modal"),
    modalTitle: document.getElementById("modal-title"),
    taskForm: document.getElementById("task-form"),
    taskIdInput: document.getElementById("task-id"),
    taskTitleInput: document.getElementById("task-title"),
    taskDescriptionInput: document.getElementById("task-description"),
    taskCategoryInput: document.getElementById("task-category"),
    taskPriorityInput: document.getElementById("task-priority"),
    taskDueDateInput: document.getElementById("task-due-date"),
    taskStatusInput: document.getElementById("task-status"),
    statusFieldGroup: document.getElementById("status-field-group"),
    titleCharCount: document.getElementById("title-char-count"),
    saveTaskBtn: document.getElementById("save-task-btn"),

    deleteModal: document.getElementById("delete-modal"),
    deleteModalMessage: document.getElementById("delete-modal-message"),
    confirmDeleteBtn: document.getElementById("confirm-delete-btn"),
    toastContainer: document.getElementById("toast-container"),
  };

  /* ------------------------------------------------------------------------
     Utilities
     ------------------------------------------------------------------------ */

  function escapeHtml(value) {
    const div = document.createElement("div");
    div.textContent = value ?? "";
    return div.innerHTML;
  }

  function formatDueDate(isoString) {
    if (!isoString) return "";
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return isoString;

    return date.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  }

  function formatTodayHeader() {
    const today = new Date().toLocaleDateString(undefined, {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    });
    elements.currentDateText.textContent = `${today} · Track priorities and stay on schedule`;
  }

  function debounce(fn, delayMs = 220) {
    let timerId = null;
    return (...args) => {
      clearTimeout(timerId);
      timerId = setTimeout(() => fn(...args), delayMs);
    };
  }

  function showToast(message, type = "success") {
    const toast = document.createElement("div");
    toast.className = `toast toast-${type}`;
    toast.setAttribute("role", "status");

    const textSpan = document.createElement("span");
    textSpan.textContent = message;

    const closeBtn = document.createElement("button");
    closeBtn.className = "toast-close";
    closeBtn.type = "button";
    closeBtn.setAttribute("aria-label", "Dismiss notification");
    closeBtn.innerHTML = "&times;";
    closeBtn.addEventListener("click", () => toast.remove());

    toast.append(textSpan, closeBtn);
    elements.toastContainer.appendChild(toast);

    setTimeout(() => {
      if (toast.isConnected) toast.remove();
    }, 3600);
  }

  /* ------------------------------------------------------------------------
     Theme Management (Light / Dark)
     ------------------------------------------------------------------------ */

  function applyTheme(theme) {
    const resolved = theme === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", resolved);
    localStorage.setItem(THEME_STORAGE_KEY, resolved);

    const isDark = resolved === "dark";
    elements.themeIconSun.classList.toggle("hidden", isDark);
    elements.themeIconMoon.classList.toggle("hidden", !isDark);
    elements.themeLabelText.textContent = isDark ? "Dark Mode" : "Light Mode";
  }

  function initTheme() {
    const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
    if (savedTheme) {
      applyTheme(savedTheme);
      return;
    }
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    applyTheme(prefersDark ? "dark" : "light");
  }

  /* ------------------------------------------------------------------------
     API Communication
     ------------------------------------------------------------------------ */

  async function apiRequest(url, options = {}) {
    const config = {
      headers: { "Content-Type": "application/json" },
      ...options,
    };

    const response = await fetch(url, config);
    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const error = new Error(data.error || "Something went wrong.");
      error.details = data.details || null;
      error.status = response.status;
      throw error;
    }

    return data;
  }

  async function loadTasks() {
    const params = new URLSearchParams({
      search: state.filters.search,
      status: state.filters.status,
      priority: state.filters.priority,
      category: state.filters.category,
      sort_by: state.filters.sortBy,
      order: state.filters.order,
    });

    try {
      const data = await apiRequest(`/api/tasks?${params.toString()}`);
      state.tasks = data.tasks || [];
      if (data.stats) {
        state.stats = data.stats;
      }
      renderDashboard();
    } catch (error) {
      showToast(error.message || "Failed to load tasks.", "error");
    }
  }

  /* ------------------------------------------------------------------------
     Rendering
     ------------------------------------------------------------------------ */

  function renderStats() {
    const { total, completed, pending, overdue, completion_percentage, categories } =
      state.stats;

    elements.statTotal.textContent = total;
    elements.statCompleted.textContent = completed;
    elements.statPending.textContent = pending;
    elements.statOverdue.textContent = overdue;
    elements.statPercentage.textContent = `${completion_percentage}%`;

    elements.progressFill.style.width = `${completion_percentage}%`;
    elements.progressTrack.setAttribute("aria-valuenow", String(completion_percentage));
    elements.progressCaption.textContent = `${completed} of ${total} task${total === 1 ? "" : "s"} completed`;

    elements.navCountAll.textContent = total;
    elements.navCountPending.textContent = pending;
    elements.navCountCompleted.textContent = completed;
    elements.navCountOverdue.textContent = overdue;
    elements.navCountOverdue.classList.toggle("has-items", overdue > 0);

    if (categories) {
      Object.entries(categories).forEach(([catName, count]) => {
        const badge = document.getElementById(`cat-count-${catName.toLowerCase()}`);
        if (badge) badge.textContent = count;
      });
    }
  }

  function hasActiveFilters() {
    return (
      state.filters.search !== "" ||
      state.filters.status !== "all" ||
      state.filters.priority !== "all" ||
      state.filters.category !== "all"
    );
  }

  function updateViewHeading() {
    const statusLabels = {
      all: "All Tasks",
      pending: "Pending Tasks",
      completed: "Completed Tasks",
      overdue: "Overdue Tasks",
    };

    const baseTitle = statusLabels[state.filters.status] || "All Tasks";
    elements.viewHeading.textContent =
      state.filters.category !== "all"
        ? `${baseTitle} · ${state.filters.category}`
        : baseTitle;

    const filterBits = [];
    if (state.filters.category !== "all") filterBits.push(state.filters.category);
    if (state.filters.priority !== "all") filterBits.push(`${state.filters.priority} Priority`);
    if (state.filters.search) filterBits.push(`"${state.filters.search}"`);

    if (filterBits.length > 0) {
      elements.activeFilterPill.textContent = `Filtered: ${filterBits.join(" · ")}`;
      elements.activeFilterPill.classList.remove("hidden");
    } else {
      elements.activeFilterPill.classList.add("hidden");
    }

    elements.resetFiltersBtn.classList.toggle("hidden", !hasActiveFilters());
  }

  function createTaskCardElement(task) {
    const isCompleted = task.status === "completed";
    const card = document.createElement("article");
    card.className = `task-card priority-${task.priority.toLowerCase()}${isCompleted ? " is-completed" : ""}`;
    card.dataset.taskId = String(task.id);

    const dueHtml = task.due_date
      ? `<span class="badge ${task.is_overdue ? "badge-overdue" : "badge-due"}">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
            <line x1="16" y1="2" x2="16" y2="6"></line>
            <line x1="8" y1="2" x2="8" y2="6"></line>
            <line x1="3" y1="10" x2="21" y2="10"></line>
          </svg>
          ${task.is_overdue ? "Overdue · " : ""}${escapeHtml(formatDueDate(task.due_date))}
        </span>`
      : "";

    const completedTag = isCompleted
      ? `<span class="badge badge-completed-tag">Completed</span>`
      : "";

    const descHtml = task.description
      ? `<p class="task-description">${escapeHtml(task.description)}</p>`
      : "";

    card.innerHTML = `
      <div class="task-card-main">
        <button
          class="task-check-btn ${isCompleted ? "checked" : ""}"
          type="button"
          data-action="toggle"
          aria-label="${isCompleted ? "Mark task as pending" : "Mark task as completed"}"
          title="${isCompleted ? "Mark as pending" : "Mark as completed"}"
        >
          ${
            isCompleted
              ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>`
              : ""
          }
        </button>

        <div class="task-body">
          <div class="task-title-row">
            <h3 class="task-title">${escapeHtml(task.title)}</h3>
            ${completedTag}
          </div>
          ${descHtml}
          <div class="task-meta">
            <span class="badge badge-priority-${task.priority.toLowerCase()}">${escapeHtml(task.priority)} Priority</span>
            <span class="badge badge-category">${escapeHtml(task.category)}</span>
            ${dueHtml}
          </div>
        </div>
      </div>

      <div class="task-actions">
        <button class="task-action-btn edit" type="button" data-action="edit" aria-label="Edit task" title="Edit task">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
          </svg>
        </button>
        <button class="task-action-btn delete" type="button" data-action="delete" aria-label="Delete task" title="Delete task">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="3 6 5 6 21 6"></polyline>
            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
          </svg>
        </button>
      </div>
    `;

    return card;
  }

  function renderTaskList() {
    const count = state.tasks.length;
    elements.resultsCount.textContent = `Showing ${count} task${count === 1 ? "" : "s"}`;
    elements.taskList.innerHTML = "";

    if (count === 0) {
      elements.emptyState.classList.remove("hidden");
      if (hasActiveFilters()) {
        elements.emptyTitle.textContent = "No matching tasks";
        elements.emptySubtitle.textContent =
          "Try adjusting your search keyword or clearing active filters.";
        elements.emptyCtaBtn.textContent = "Reset Filters";
        elements.emptyCtaBtn.dataset.mode = "reset";
      } else {
        elements.emptyTitle.textContent = "No tasks yet";
        elements.emptySubtitle.textContent =
          "Create your first task to start organizing your schedule.";
        elements.emptyCtaBtn.textContent = "Create Task";
        elements.emptyCtaBtn.dataset.mode = "create";
      }
      return;
    }

    elements.emptyState.classList.add("hidden");
    const fragment = document.createDocumentFragment();
    state.tasks.forEach((task) => fragment.appendChild(createTaskCardElement(task)));
    elements.taskList.appendChild(fragment);
  }

  function renderDashboard() {
    renderStats();
    updateViewHeading();
    renderTaskList();
  }

  /* ------------------------------------------------------------------------
     Modals & Form Validation
     ------------------------------------------------------------------------ */

  function clearFormErrors() {
    const fieldMap = {
      title: elements.taskTitleInput,
      description: elements.taskDescriptionInput,
      category: elements.taskCategoryInput,
      priority: elements.taskPriorityInput,
      due_date: elements.taskDueDateInput,
      status: elements.taskStatusInput,
    };

    Object.entries(fieldMap).forEach(([key, input]) => {
      input.classList.remove("input-invalid");
      const errorEl = document.getElementById(`error-${key}`);
      if (errorEl) errorEl.textContent = "";
    });
  }

  function displayFormErrors(errors) {
    const fieldMap = {
      title: elements.taskTitleInput,
      description: elements.taskDescriptionInput,
      category: elements.taskCategoryInput,
      priority: elements.taskPriorityInput,
      due_date: elements.taskDueDateInput,
      status: elements.taskStatusInput,
    };

    Object.entries(errors).forEach(([field, message]) => {
      const input = fieldMap[field];
      const errorEl = document.getElementById(`error-${field}`);
      if (input) input.classList.add("input-invalid");
      if (errorEl) errorEl.textContent = message;
    });
  }

  function updateTitleCounter() {
    elements.titleCharCount.textContent = `${elements.taskTitleInput.value.length} / 120`;
  }

  function openTaskModal(task = null) {
    clearFormErrors();
    elements.taskForm.reset();

    if (task) {
      elements.modalTitle.textContent = "Edit Task";
      elements.saveTaskBtn.textContent = "Update Task";
      elements.taskIdInput.value = String(task.id);
      elements.taskTitleInput.value = task.title;
      elements.taskDescriptionInput.value = task.description || "";
      elements.taskCategoryInput.value = task.category || "Personal";
      elements.taskPriorityInput.value = task.priority || "Medium";
      elements.taskDueDateInput.value = task.due_date ? task.due_date.slice(0, 16) : "";
      elements.taskStatusInput.value = task.status || "pending";
      elements.statusFieldGroup.classList.remove("hidden");
    } else {
      elements.modalTitle.textContent = "Create New Task";
      elements.saveTaskBtn.textContent = "Save Task";
      elements.taskIdInput.value = "";
      elements.taskPriorityInput.value = "Medium";
      elements.taskCategoryInput.value =
        state.filters.category !== "all" ? state.filters.category : "Personal";
      elements.taskStatusInput.value = "pending";
      elements.statusFieldGroup.classList.add("hidden");
    }

    updateTitleCounter();
    elements.taskModal.classList.remove("hidden");
    elements.taskTitleInput.focus();
  }

  function openDeleteModal(task) {
    state.pendingDeleteId = task.id;
    elements.deleteModalMessage.textContent = `Are you sure you want to delete "${task.title}"? This action cannot be undone.`;
    elements.deleteModal.classList.remove("hidden");
    elements.confirmDeleteBtn.focus();
  }

  function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) modal.classList.add("hidden");
    if (modalId === "delete-modal") state.pendingDeleteId = null;
  }

  function validateClientForm(payload) {
    const errors = {};
    if (!payload.title) {
      errors.title = "Please enter a task title.";
    } else if (payload.title.length > 120) {
      errors.title = "Title cannot exceed 120 characters.";
    }

    if (payload.description.length > 2000) {
      errors.description = "Description cannot exceed 2000 characters.";
    }
    return errors;
  }

  async function handleFormSubmit(event) {
    event.preventDefault();
    clearFormErrors();

    const taskId = elements.taskIdInput.value.trim();
    const payload = {
      title: elements.taskTitleInput.value.trim(),
      description: elements.taskDescriptionInput.value.trim(),
      category: elements.taskCategoryInput.value,
      priority: elements.taskPriorityInput.value,
      due_date: elements.taskDueDateInput.value || null,
      status: taskId ? elements.taskStatusInput.value : "pending",
    };

    const clientErrors = validateClientForm(payload);
    if (Object.keys(clientErrors).length > 0) {
      displayFormErrors(clientErrors);
      return;
    }

    elements.saveTaskBtn.disabled = true;

    try {
      const isEdit = Boolean(taskId);
      const url = isEdit ? `/api/tasks/${taskId}` : "/api/tasks";
      const method = isEdit ? "PUT" : "POST";
      const data = await apiRequest(url, {
        method,
        body: JSON.stringify(payload),
      });

      closeModal("task-modal");
      showToast(data.message || (isEdit ? "Task updated." : "Task created."), "success");
      await loadTasks();
    } catch (error) {
      if (error.details) {
        displayFormErrors(error.details);
      }
      showToast(error.message || "Could not save task.", "error");
    } finally {
      elements.saveTaskBtn.disabled = false;
    }
  }

  async function handleToggleTask(taskId) {
    try {
      const data = await apiRequest(`/api/tasks/${taskId}/toggle`, {
        method: "PATCH",
      });
      showToast(data.message || "Task status updated.", "success");
      await loadTasks();
    } catch (error) {
      showToast(error.message || "Failed to update task status.", "error");
    }
  }

  async function handleConfirmDelete() {
    if (!state.pendingDeleteId) return;
    elements.confirmDeleteBtn.disabled = true;

    try {
      const data = await apiRequest(`/api/tasks/${state.pendingDeleteId}`, {
        method: "DELETE",
      });
      closeModal("delete-modal");
      showToast(data.message || "Task deleted.", "success");
      await loadTasks();
    } catch (error) {
      showToast(error.message || "Failed to delete task.", "error");
    } finally {
      elements.confirmDeleteBtn.disabled = false;
    }
  }

  /* ------------------------------------------------------------------------
     Sidebar & Filter Sync
     ------------------------------------------------------------------------ */

  function setSidebarOpen(isOpen) {
    elements.sidebar.classList.toggle("open", isOpen);
    elements.sidebarBackdrop.classList.toggle("open", isOpen);
  }

  function syncSidebarActiveStates() {
    document.querySelectorAll("[data-view]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.view === state.filters.status);
    });
    document.querySelectorAll("[data-category]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.category === state.filters.category);
    });
  }

  function resetAllFilters() {
    state.filters.search = "";
    state.filters.status = "all";
    state.filters.priority = "all";
    state.filters.category = "all";

    elements.searchInput.value = "";
    elements.clearSearchBtn.classList.add("hidden");
    elements.statusFilter.value = "all";
    elements.priorityFilter.value = "all";
    syncSidebarActiveStates();
    loadTasks();
  }

  /* ------------------------------------------------------------------------
     Event Bindings
     ------------------------------------------------------------------------ */

  function bindEvents() {
    // Mobile sidebar drawer
    elements.openSidebarBtn.addEventListener("click", () => setSidebarOpen(true));
    elements.closeSidebarBtn.addEventListener("click", () => setSidebarOpen(false));
    elements.sidebarBackdrop.addEventListener("click", () => setSidebarOpen(false));

    // Theme toggle
    elements.themeToggleBtn.addEventListener("click", () => {
      const current = document.documentElement.getAttribute("data-theme");
      applyTheme(current === "dark" ? "light" : "dark");
    });

    // Open New Task modal
    elements.sidebarNewTaskBtn.addEventListener("click", () => {
      setSidebarOpen(false);
      openTaskModal();
    });
    elements.headerNewTaskBtn.addEventListener("click", () => openTaskModal());
    elements.emptyCtaBtn.addEventListener("click", () => {
      if (elements.emptyCtaBtn.dataset.mode === "reset") {
        resetAllFilters();
      } else {
        openTaskModal();
      }
    });

    // Sidebar view navigation
    document.querySelectorAll("[data-view]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.filters.status = btn.dataset.view;
        elements.statusFilter.value = state.filters.status;
        syncSidebarActiveStates();
        setSidebarOpen(false);
        loadTasks();
      });
    });

    // Sidebar category navigation
    document.querySelectorAll("[data-category]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.filters.category = btn.dataset.category;
        syncSidebarActiveStates();
        setSidebarOpen(false);
        loadTasks();
      });
    });

    // Search input (debounced)
    const debouncedSearch = debounce(() => {
      state.filters.search = elements.searchInput.value.trim();
      loadTasks();
    }, 220);

    elements.searchInput.addEventListener("input", () => {
      elements.clearSearchBtn.classList.toggle("hidden", !elements.searchInput.value);
      debouncedSearch();
    });

    elements.clearSearchBtn.addEventListener("click", () => {
      elements.searchInput.value = "";
      elements.clearSearchBtn.classList.add("hidden");
      state.filters.search = "";
      loadTasks();
    });

    // Dropdown filters & sort
    elements.statusFilter.addEventListener("change", () => {
      state.filters.status = elements.statusFilter.value;
      syncSidebarActiveStates();
      loadTasks();
    });

    elements.priorityFilter.addEventListener("change", () => {
      state.filters.priority = elements.priorityFilter.value;
      loadTasks();
    });

    elements.sortSelect.addEventListener("change", () => {
      const [sortBy, order] = elements.sortSelect.value.split(":");
      state.filters.sortBy = sortBy;
      state.filters.order = order;
      loadTasks();
    });

    elements.resetFiltersBtn.addEventListener("click", resetAllFilters);

    // Task card actions (event delegation)
    elements.taskList.addEventListener("click", (event) => {
      const actionBtn = event.target.closest("[data-action]");
      if (!actionBtn) return;

      const card = actionBtn.closest(".task-card");
      if (!card) return;

      const taskId = Number(card.dataset.taskId);
      const task = state.tasks.find((item) => item.id === taskId);
      if (!task) return;

      const action = actionBtn.dataset.action;
      if (action === "toggle") {
        handleToggleTask(taskId);
      } else if (action === "edit") {
        openTaskModal(task);
      } else if (action === "delete") {
        openDeleteModal(task);
      }
    });

    // Form & Modals
    elements.taskTitleInput.addEventListener("input", updateTitleCounter);
    elements.taskForm.addEventListener("submit", handleFormSubmit);
    elements.confirmDeleteBtn.addEventListener("click", handleConfirmDelete);

    document.querySelectorAll("[data-close-modal]").forEach((el) => {
      el.addEventListener("click", () => closeModal(el.dataset.closeModal));
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        closeModal("task-modal");
        closeModal("delete-modal");
        setSidebarOpen(false);
      }
    });
  }

  /* ------------------------------------------------------------------------
     Bootstrap
     ------------------------------------------------------------------------ */

  document.addEventListener("DOMContentLoaded", () => {
    initTheme();
    formatTodayHeader();
    bindEvents();
    loadTasks();
  });
})();
