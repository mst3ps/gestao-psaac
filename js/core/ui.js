export function mostrarToast(msg, duration = 3200) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => t.classList.add('hidden'), duration);
}

export function fecharModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.add('hidden');
}

export function abrirModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.remove('hidden');
}

export function setupGlobalDropdownClose() {
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.multi-dropdown')) {
      document.querySelectorAll('.multi-menu').forEach(m => m.classList.add('hidden'));
      document.querySelectorAll('.multi-dropdown').forEach(d => d.classList.remove('open'));
    }
  });
}

export function toggleDropdown(ddId) {
  const dd = document.getElementById(ddId);
  if (!dd) return;
  const menu = dd.querySelector('.multi-menu');
  const isHidden = menu.classList.contains('hidden');

  document.querySelectorAll('.multi-menu').forEach(m => m.classList.add('hidden'));
  document.querySelectorAll('.multi-dropdown').forEach(d => d.classList.remove('open'));

  if (isHidden) {
    menu.classList.remove('hidden');
    dd.classList.add('open');
  }
}

export function renderizarChips(containerId, items, checkedByDefault, onChangeCallback = null) {
  const box = document.getElementById(containerId);
  if (!box) return;
  box.innerHTML = '';
  items.forEach(item => {
    const label = document.createElement('label');
    label.className = 'chip-item' + (checkedByDefault ? ' active' : '');
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.value = item;
    cb.checked = checkedByDefault;
    cb.onchange = () => {
      label.classList.toggle('active', cb.checked);
      if (onChangeCallback) onChangeCallback();
    };
    label.appendChild(cb);
    label.appendChild(document.createTextNode(' ' + item));
    box.appendChild(label);
  });
}

export function toggleChips(boxId, state, onChangeCallback = null) {
  document.querySelectorAll(`#${boxId} input[type="checkbox"]`).forEach(cb => {
    cb.checked = state;
    cb.parentElement.classList.toggle('active', state);
  });
  if (onChangeCallback) onChangeCallback();
}