import { getTasks, updateTask, createTask, getUsers, createUser, updateUser, deleteUser } from './api.js';
import { getCurrentUser, logout } from './auth.js';

// ── Estado de la sección activa ───────────────────────────────────────────────
let currentSection = 'board';

// ── Entrada principal ─────────────────────────────────────────────────────────
export async function setupBoard(router) {
  const user = getCurrentUser();
  if (!user) return;

  // Botón de logout en el header
  const header = document.querySelector('header');
  if (header) {
    const actionsContainer = header.lastElementChild;
    const logoutBtn = document.createElement('button');
    logoutBtn.className = "material-symbols-outlined text-error hover:bg-error-container p-2 rounded-full transition-colors ml-2";
    logoutBtn.textContent = "logout";
    logoutBtn.title = "Cerrar sesión";
    logoutBtn.onclick = () => logout(router);
    actionsContainer.appendChild(logoutBtn);
  }

  // Construir la navegación en el aside
  setupSidebar(user);

  // Renderizar sección inicial (board)
  await switchSection('board', user);
}

// ── Sidebar con navegación de secciones ──────────────────────────────────────
function setupSidebar(user) {
  const aside = document.querySelector('aside');
  if (!aside) return;

  // Limpiar contenido previo del aside
  aside.innerHTML = '';

  // Nav items
  const navItems = [
    { id: 'board', icon: 'dashboard', label: 'Board' },
  ];
  if (user.role === 'admin') {
    navItems.push({ id: 'users', icon: 'group', label: 'Usuarios' });
  }

  // Contenedor de nav
  const nav = document.createElement('nav');
  nav.className = 'flex flex-col gap-1 px-2 pt-4 flex-1';

  navItems.forEach(item => {
    const btn = document.createElement('button');
    btn.id = `nav-${item.id}`;
    btn.className = `flex items-center gap-3 px-3 py-2.5 rounded-xl text-left w-full transition-colors font-label-md text-label-md
      text-on-surface-variant hover:bg-secondary-container hover:text-on-secondary-container`;
    btn.innerHTML = `
      <span class="material-symbols-outlined text-xl">${item.icon}</span>
      <span>${item.label}</span>
    `;
    btn.onclick = () => switchSection(item.id, user);
    nav.appendChild(btn);
  });

  aside.appendChild(nav);

  // Botón de acción contextual (se actualizará según la sección)
  const actionWrapper = document.createElement('div');
  actionWrapper.id = 'aside-action';
  actionWrapper.className = 'px-3 pb-4 mt-auto';
  aside.appendChild(actionWrapper);
}

// ── Cambio de sección (solo reemplaza el contenido principal) ─────────────────
async function switchSection(sectionId, user) {
  currentSection = sectionId;

  // Actualizar estilos activos en la nav
  document.querySelectorAll('[id^="nav-"]').forEach(btn => {
    const isActive = btn.id === `nav-${sectionId}`;
    btn.className = `flex items-center gap-3 px-3 py-2.5 rounded-xl text-left w-full transition-colors font-label-md text-label-md
      ${isActive
        ? 'bg-secondary-container text-on-secondary-container font-medium'
        : 'text-on-surface-variant hover:bg-secondary-container hover:text-on-secondary-container'}`;
  });

  // Contenedor principal (área a la derecha del aside)
  const mainArea = document.getElementById('main-content');
  if (!mainArea) return;

  if (sectionId === 'board') {
    await renderBoardSection(user, mainArea);
  } else if (sectionId === 'users') {
    await renderUsersSection(mainArea);
  }
}

// ── Sección BOARD ─────────────────────────────────────────────────────────────
async function renderBoardSection(user, container) {
  // Restaurar el botón de acción del aside
  const actionWrapper = document.getElementById('aside-action');
  if (actionWrapper) {
    if (user.role === 'admin') {
      actionWrapper.innerHTML = `
        <button id="new-task-btn"
          class="flex items-center gap-2 w-full px-3 py-2.5 bg-primary text-on-primary rounded-xl font-label-md text-label-md transition-colors hover:opacity-90">
          <span class="material-symbols-outlined text-xl">add</span>
          Nueva Tarea
        </button>
      `;
      document.getElementById('new-task-btn').onclick = () => openTaskModal();
    } else {
      actionWrapper.innerHTML = '';
    }
  }

  // Reemplazar solo el contenido del área principal con las columnas kanban
  container.innerHTML = `
    <div class="flex gap-4 h-full overflow-x-auto p-4">
      ${['todo', 'in progress', 'in review', 'done'].map((status, i) => `
        <div class="kanban-column flex flex-col min-w-[260px] w-[260px] bg-surface-container rounded-xl p-3">
          <div class="flex items-center justify-between mb-3 px-1">
            <h3 class="font-title-sm text-title-sm text-on-surface capitalize">${status}</h3>
            <span class="bg-secondary-container text-on-secondary-container text-xs font-medium px-2 py-0.5 rounded-full">0</span>
          </div>
          <div class="custom-scrollbar flex-1 overflow-y-auto space-y-2 min-h-[100px]"></div>
        </div>
      `).join('')}
    </div>
  `;

  await renderTasks();
}

// ── Sección USUARIOS ──────────────────────────────────────────────────────────
async function renderUsersSection(container) {
  // Botón de acción del aside para usuarios
  const actionWrapper = document.getElementById('aside-action');
  if (actionWrapper) {
    actionWrapper.innerHTML = `
      <button id="new-user-btn"
        class="flex items-center gap-2 w-full px-3 py-2.5 bg-primary text-on-primary rounded-xl font-label-md text-label-md transition-colors hover:opacity-90">
        <span class="material-symbols-outlined text-xl">person_add</span>
        Nuevo Usuario
      </button>
    `;
    document.getElementById('new-user-btn').onclick = () => openUserModal();
  }

  container.innerHTML = `
    <div class="p-6 h-full overflow-y-auto">
      <div class="flex items-center justify-between mb-6">
        <h2 class="font-headline-sm text-headline-sm text-on-surface">Usuarios registrados</h2>
      </div>
      <div id="users-table-wrapper">
        <div class="flex justify-center py-12">
          <span class="material-symbols-outlined animate-spin text-primary text-4xl">progress_activity</span>
        </div>
      </div>
    </div>
  `;

  await refreshUsersTable();
}

async function refreshUsersTable() {
  const wrapper = document.getElementById('users-table-wrapper');
  if (!wrapper) return;

  const users = await getUsers();

  const roleColors = {
    admin: 'bg-tertiary-container text-on-tertiary-container',
    coder: 'bg-primary-container text-on-primary-container',
  };

  wrapper.innerHTML = `
    <div class="overflow-hidden rounded-xl border border-outline-variant">
      <table class="w-full text-left border-collapse">
        <thead>
          <tr class="bg-surface-container">
            <th class="px-4 py-3 font-label-md text-label-md text-on-surface-variant">Nombre</th>
            <th class="px-4 py-3 font-label-md text-label-md text-on-surface-variant">Correo</th>
            <th class="px-4 py-3 font-label-md text-label-md text-on-surface-variant">Rol</th>
            <th class="px-4 py-3 font-label-md text-label-md text-on-surface-variant text-right">Acciones</th>
          </tr>
        </thead>
        <tbody>
          ${users.map(u => `
            <tr class="border-t border-outline-variant hover:bg-surface-container/50 transition-colors" data-user-id="${u.id}">
              <td class="px-4 py-3">
                <div class="flex items-center gap-3">
                  <div class="w-8 h-8 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center font-label-md text-label-md uppercase select-none">
                    ${u.name?.charAt(0) || '?'}
                  </div>
                  <span class="font-body-md text-body-md text-on-surface">${u.name}</span>
                </div>
              </td>
              <td class="px-4 py-3 font-body-sm text-body-sm text-on-surface-variant">${u.email}</td>
              <td class="px-4 py-3">
                <span class="px-2 py-0.5 rounded-full text-xs font-medium ${roleColors[u.role] || 'bg-surface-container text-on-surface'}">
                  ${u.role}
                </span>
              </td>
              <td class="px-4 py-3">
                <div class="flex justify-end gap-1">
                  <button
                    class="material-symbols-outlined text-on-surface-variant hover:text-primary hover:bg-primary-container p-1.5 rounded-lg transition-colors text-xl"
                    title="Editar usuario"
                    data-action="edit" data-id="${u.id}">
                    edit
                  </button>
                  <button
                    class="material-symbols-outlined text-on-surface-variant hover:text-error hover:bg-error-container p-1.5 rounded-lg transition-colors text-xl"
                    title="Eliminar usuario"
                    data-action="delete" data-id="${u.id}">
                    delete
                  </button>
                </div>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;

  // Listeners de la tabla
  wrapper.querySelectorAll('[data-action="edit"]').forEach(btn => {
    btn.onclick = async () => {
      const userId = btn.dataset.id;
      const user = users.find(u => u.id == userId);
      if (user) openUserModal(user);
    };
  });

  wrapper.querySelectorAll('[data-action="delete"]').forEach(btn => {
    btn.onclick = () => confirmDeleteUser(btn.dataset.id, users.find(u => u.id == btn.dataset.id)?.name);
  });
}

// ── Modal de usuario (crear / editar) ─────────────────────────────────────────
async function openUserModal(user = null) {
  const isEdit = !!user;

  const modal = document.createElement('div');
  modal.className = 'fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4';
  modal.innerHTML = `
    <div class="bg-surface p-xl rounded-xl w-full max-w-md space-y-md shadow-xl">
      <h2 class="font-headline-md text-headline-md text-primary">
        ${isEdit ? 'Editar Usuario' : 'Nuevo Usuario'}
      </h2>
      <div class="space-y-sm">
        <div>
          <label class="block font-label-md text-on-surface mb-1">Nombre</label>
          <input id="u-name" required type="text"
            class="w-full px-md py-sm bg-white border border-outline-variant rounded-lg focus:outline-none focus:border-primary"
            value="${user?.name || ''}">
        </div>
        <div>
          <label class="block font-label-md text-on-surface mb-1">Correo electrónico</label>
          <input id="u-email" required type="email"
            class="w-full px-md py-sm bg-white border border-outline-variant rounded-lg focus:outline-none focus:border-primary"
            value="${user?.email || ''}">
        </div>
        <div>
          <label class="block font-label-md text-on-surface mb-1">
            ${isEdit ? 'Nueva contraseña (dejar vacío para no cambiar)' : 'Contraseña'}
          </label>
          <input id="u-password" type="password"
            class="w-full px-md py-sm bg-white border border-outline-variant rounded-lg focus:outline-none focus:border-primary"
            placeholder="${isEdit ? '••••••••' : ''}">
        </div>
        <div>
          <label class="block font-label-md text-on-surface mb-1">Rol</label>
          <select id="u-role"
            class="w-full px-md py-sm bg-white border border-outline-variant rounded-lg focus:outline-none focus:border-primary">
            <option value="coder"  ${user?.role === 'coder'  ? 'selected' : ''}>Coder</option>
            <option value="admin"  ${user?.role === 'admin'  ? 'selected' : ''}>Admin</option>
          </select>
        </div>
        <div id="u-error" class="hidden text-error font-body-sm text-body-sm"></div>
        <div class="flex justify-end gap-2 pt-md">
          <button id="u-cancel"
            class="px-md py-sm border border-outline-variant rounded-lg font-label-md text-on-surface hover:bg-surface-container transition-colors">
            Cancelar
          </button>
          <button id="u-save"
            class="px-md py-sm bg-primary text-on-primary rounded-lg font-label-md hover:opacity-90 transition-opacity">
            Guardar
          </button>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  const showError = (msg) => {
    const el = document.getElementById('u-error');
    el.textContent = msg;
    el.classList.remove('hidden');
  };

  document.getElementById('u-cancel').onclick = () => modal.remove();

  document.getElementById('u-save').onclick = async () => {
    const name     = document.getElementById('u-name').value.trim();
    const email    = document.getElementById('u-email').value.trim();
    const password = document.getElementById('u-password').value;
    const role     = document.getElementById('u-role').value;

    if (!name || !email) return showError('Nombre y correo son obligatorios.');
    if (!isEdit && !password) return showError('La contraseña es obligatoria al crear un usuario.');

    const payload = { name, email, role };
    if (password) payload.password = password;

    if (isEdit) {
      await updateUser(user.id, payload);
    } else {
      await createUser(payload);
    }

    modal.remove();
    await refreshUsersTable();
  };
}

// ── Confirmación de eliminación ───────────────────────────────────────────────
function confirmDeleteUser(userId, userName) {
  const modal = document.createElement('div');
  modal.className = 'fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4';
  modal.innerHTML = `
    <div class="bg-surface p-xl rounded-xl w-full max-w-sm space-y-md shadow-xl">
      <div class="flex items-center gap-3">
        <span class="material-symbols-outlined text-error text-3xl">warning</span>
        <h2 class="font-headline-sm text-headline-sm text-on-surface">Eliminar usuario</h2>
      </div>
      <p class="font-body-md text-body-md text-on-surface-variant">
        ¿Seguro que deseas eliminar a <strong class="text-on-surface">${userName || 'este usuario'}</strong>?
        Esta acción no se puede deshacer.
      </p>
      <div class="flex justify-end gap-2 pt-sm">
        <button id="del-cancel"
          class="px-md py-sm border border-outline-variant rounded-lg font-label-md text-on-surface hover:bg-surface-container transition-colors">
          Cancelar
        </button>
        <button id="del-confirm"
          class="px-md py-sm bg-error text-on-error rounded-lg font-label-md hover:opacity-90 transition-opacity">
          Eliminar
        </button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  document.getElementById('del-cancel').onclick = () => modal.remove();
  document.getElementById('del-confirm').onclick = async () => {
    await deleteUser(userId);
    modal.remove();
    await refreshUsersTable();
  };
}

// ── Renderizado de tareas (kanban) ────────────────────────────────────────────
async function renderTasks() {
  const [tasks, users] = await Promise.all([getTasks(), getUsers()]);
  const user = getCurrentUser();

  const columns = document.querySelectorAll('.kanban-column');
  if (columns.length < 4) return;

  const statuses = ['todo', 'in progress', 'in review', 'done'];

  const columnMap = {
    'todo':        columns[0].querySelector('.custom-scrollbar'),
    'in progress': columns[1].querySelector('.custom-scrollbar'),
    'in review':   columns[2].querySelector('.custom-scrollbar'),
    'done':        columns[3].querySelector('.custom-scrollbar')
  };

  Object.entries(columnMap).forEach(([status, col], index) => {
    if (!col) return;
    col.innerHTML = '';

    if (!col.dataset.dropSetup) {
      col.dataset.dropSetup = 'true';

      col.addEventListener('dragover', (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
      });

      col.addEventListener('drop', async (e) => {
        e.preventDefault();
        const taskId = e.dataTransfer.getData('text/plain');
        if (taskId) {
          await updateTask(taskId, { status: statuses[index] });
          renderTasks();
        }
      });
    }
  });

  tasks.forEach(task => {
    task.user = users.find(u => u.id == task.userId);
    const canEdit = user.role === 'admin' || (user.role === 'coder' && task.userId == user.id);

    const card = document.createElement('div');
    card.className = `task-card bg-surface border border-outline-variant rounded-xl p-3 shadow-sm ${canEdit ? 'cursor-pointer' : ''}`;
    if (task.status === 'done') card.classList.add('opacity-80');

    card.innerHTML = `
      <div class="flex items-start justify-between mb-2">
        <span class="bg-primary-fixed text-on-primary-fixed-variant px-2 py-0.5 rounded-full font-label-sm text-label-sm capitalize">
          ${task.status}
        </span>
      </div>
      <h4 class="font-label-md text-label-md text-on-surface mb-1">${task.title}</h4>
      <p class="font-body-sm text-body-sm text-on-surface-variant line-clamp-2">${task.description}</p>
      <div class="mt-3 flex items-center gap-2">
        <div class="w-5 h-5 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center text-xs uppercase select-none">
          ${task.user?.name?.charAt(0) || '?'}
        </div>
        <span class="font-label-sm text-label-sm text-outline">
          ${task.user?.name || task.userId}
        </span>
      </div>
    `;

    if (canEdit) {
      card.draggable = true;
      card.addEventListener('dragstart', (e) => {
        e.dataTransfer.setData('text/plain', task.id);
        e.dataTransfer.effectAllowed = 'move';
        setTimeout(() => card.style.opacity = '0.5', 0);
      });
      card.addEventListener('dragend', () => { card.style.opacity = '1'; });
      card.onclick = () => openTaskModal(task);
    }

    const statusKey = columnMap[task.status] ? task.status : 'todo';
    const container = columnMap[statusKey];
    if (container) container.appendChild(card);
  });

  updateCounts();
}

function updateCounts() {
  const columns = document.querySelectorAll('.kanban-column');
  columns.forEach(col => {
    const count = col.querySelectorAll('.task-card').length;
    const badge = col.querySelector('h3 + span');
    if (badge) badge.textContent = count;
  });
}

// ── Modal de tarea ────────────────────────────────────────────────────────────
async function openTaskModal(task = null) {
  const user = getCurrentUser();
  const isEdit = !!task;
  const isAdmin = user.role === 'admin';

  let users = [];
  if (isAdmin) users = await getUsers();

  const modal = document.createElement('div');
  modal.className = 'fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4';
  modal.innerHTML = `
    <div class="bg-surface p-xl rounded-xl w-full max-w-md space-y-md shadow-xl">
      <h2 class="font-headline-md text-headline-md text-primary">${isEdit ? 'Editar Tarea' : 'Nueva Tarea'}</h2>
      <div class="space-y-sm">
        <div>
          <label class="block font-label-md text-on-surface mb-1">Título</label>
          <input id="t-title" required
            class="w-full px-md py-sm bg-white border border-outline-variant rounded-lg focus:outline-none focus:border-primary"
            value="${task?.title || ''}" ${isAdmin ? '' : 'readonly'}>
        </div>
        <div>
          <label class="block font-label-md text-on-surface mb-1">Descripción</label>
          <textarea id="t-desc" required
            class="w-full px-md py-sm bg-white border border-outline-variant rounded-lg focus:outline-none focus:border-primary h-24 resize-none">${task?.description || ''}</textarea>
        </div>
        <div>
          <label class="block font-label-md text-on-surface mb-1">Estado</label>
          <select id="t-status"
            class="w-full px-md py-sm bg-white border border-outline-variant rounded-lg focus:outline-none focus:border-primary">
            <option value="todo"        ${task?.status === 'todo'        ? 'selected' : ''}>To Do</option>
            <option value="in progress" ${task?.status === 'in progress' ? 'selected' : ''}>In Progress</option>
            <option value="in review"   ${task?.status === 'in review'   ? 'selected' : ''}>In Review</option>
            <option value="done"        ${task?.status === 'done'        ? 'selected' : ''}>Done</option>
          </select>
        </div>
        ${isAdmin ? `
        <div>
          <label class="block font-label-md text-on-surface mb-1">Asignar a</label>
          <select id="t-user"
            class="w-full px-md py-sm bg-white border border-outline-variant rounded-lg focus:outline-none focus:border-primary">
            ${users.map(u => `<option value="${u.id}" ${task?.userId == u.id ? 'selected' : ''}>${u.name} (${u.role})</option>`).join('')}
          </select>
        </div>
        ` : ''}
        <div class="flex justify-end gap-2 pt-md">
          <button id="t-cancel"
            class="px-md py-sm border border-outline-variant rounded-lg font-label-md text-on-surface hover:bg-surface-container transition-colors">
            Cancelar
          </button>
          <button id="t-save"
            class="px-md py-sm bg-primary text-on-primary rounded-lg font-label-md hover:opacity-90 transition-opacity">
            Guardar
          </button>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  document.getElementById('t-cancel').onclick = () => modal.remove();
  document.getElementById('t-save').onclick = async () => {
    const title       = document.getElementById('t-title').value;
    const description = document.getElementById('t-desc').value;
    const status      = document.getElementById('t-status').value;
    let userId = task ? task.userId : user.id;
    if (isAdmin) userId = parseInt(document.getElementById('t-user').value);

    if (isEdit) {
      await updateTask(task.id, { title, description, status, userId });
    } else {
      await createTask({ title, description, status, userId });
    }

    modal.remove();
    renderTasks();
  };
}