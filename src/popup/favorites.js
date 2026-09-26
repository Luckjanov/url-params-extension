// Favorites: saved { key, value } params the user can add to the URL in one click.
// Stored in chrome.storage.sync so they follow the user's Chrome profile.
// Relies on globals from popup.js (render, addParams), which loads after this file.

const FAVORITES_KEY = 'favorites';
// Field edits save while typing, debounced to stay under chrome.storage.sync's write quota
// (120 writes/min) while still saving edits made right before the popup closes.
const FAVORITE_EDIT_SAVE_DELAY = 300;

let favorites = [];
// 'closed' | 'list' | 'edit'
let favoritesMode = 'closed';
// Shown in the panel when storage fails, so a lost save isn't silent.
let favoritesError = '';
let pendingSave;

function storageUnavailableMessage() {
  return chrome.storage?.sync ? '' : t('storageMissing');
}

async function loadFavorites() {
  favoritesError = storageUnavailableMessage();
  if (favoritesError) return [];
  try {
    const { [FAVORITES_KEY]: stored } = await chrome.storage.sync.get(FAVORITES_KEY);
    return Array.isArray(stored) ? stored : [];
  } catch (error) {
    console.warn('URL Params: could not load favorites', error);
    favoritesError = t('loadFailed', error.message);
    return [];
  }
}

async function saveFavorites() {
  clearTimeout(pendingSave);
  if (storageUnavailableMessage()) return;
  try {
    await chrome.storage.sync.set({ [FAVORITES_KEY]: favorites });
    if (favoritesError) {
      favoritesError = '';
      render();
    }
  } catch (error) {
    console.warn('URL Params: could not save favorites', error);
    favoritesError = t('saveFailed', error.message);
    render();
  }
}

function saveFavoritesSoon() {
  clearTimeout(pendingSave);
  pendingSave = setTimeout(saveFavorites, FAVORITE_EDIT_SAVE_DELAY);
}

function setFavoritesMode(mode) {
  favoritesMode = mode;
  render();
}

function renderFavoritesToggle() {
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'favorites-toggle';
  toggle.textContent = t('favorites');
  toggle.setAttribute('aria-expanded', String(favoritesMode !== 'closed'));
  toggle.addEventListener('click', () => setFavoritesMode(favoritesMode === 'closed' ? 'list' : 'closed'));
  return toggle;
}

// `existing` is a Set of JSON-encoded { key, value } pairs already in the URL.
function renderFavorites(existing) {
  const section = document.createElement('section');
  section.className = 'favorites';
  if (favoritesError) {
    const error = document.createElement('p');
    error.className = 'favorites-error';
    error.setAttribute('role', 'alert');
    error.textContent = favoritesError;
    section.append(error);
  }
  section.append(...(favoritesMode === 'edit' ? renderFavoritesEdit() : renderFavoritesList(existing)));
  return section;
}

function renderFavoritesList(existing) {
  const footer = renderFavoritesFooter(t('edit'), () => setFavoritesMode('edit'));

  if (favorites.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'favorites-empty';
    empty.textContent = t('favoritesEmpty');
    return [empty, footer];
  }

  const list = document.createElement('ul');
  list.className = 'favorites-list';

  for (const pair of favorites) {
    const inUrl = existing.has(JSON.stringify({ key: pair.key, value: pair.value }));

    const item = document.createElement('li');

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'favorite';
    button.disabled = inUrl;
    button.title = inUrl ? t('alreadyInUrl') : t('addFavoriteTitle', `${pair.key}=${pair.value}`);

    const keyEl = document.createElement('span');
    keyEl.className = 'param-key';
    keyEl.textContent = pair.key;

    const valueEl = document.createElement('span');
    valueEl.className = 'favorite-value';
    valueEl.textContent = pair.value;

    button.append(keyEl, ':', valueEl);
    button.addEventListener('click', () => addParams([pair]));

    item.append(button);
    list.append(item);
  }

  return [list, footer];
}

function renderFavoritesEdit() {
  const list = document.createElement('ul');
  list.className = 'favorites-edit';

  favorites.forEach((pair, index) => {
    list.append(renderFavoriteEditItem(list, pair, index));
  });

  // Live reordering: the dragged row moves as the pointer crosses other rows' midpoints.
  list.addEventListener('dragover', (event) => {
    const dragging = list.querySelector('.dragging');
    if (!dragging) return;
    event.preventDefault();
    const target = event.target.closest('li');
    if (!target || target === dragging || target.parentElement !== list) return;
    const rect = target.getBoundingClientRect();
    const after = event.clientY > rect.top + rect.height / 2;
    list.insertBefore(dragging, after ? target.nextSibling : target);
  });
  list.addEventListener('drop', (event) => event.preventDefault());

  return [list, renderFavoriteAddForm(), renderFavoritesFooter(t('done'), () => setFavoritesMode('list'))];
}

function renderFavoriteEditItem(list, pair, index) {
  const item = document.createElement('li');
  item.className = 'param favorite-edit';
  item.dataset.index = String(index);

  // Only the handle starts a drag, so text in the inputs can still be selected with the mouse.
  const handle = document.createElement('button');
  handle.type = 'button';
  handle.className = 'drag-handle';
  handle.textContent = '⠿';
  handle.title = t('dragTitle');
  handle.setAttribute('aria-label', t('moveAria', pair.key));
  handle.addEventListener('pointerdown', () => {
    item.draggable = true;
  });
  handle.addEventListener('pointerup', () => {
    item.draggable = false;
  });
  handle.addEventListener('keydown', (event) => {
    const offset = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    if (!offset) return;
    event.preventDefault();
    moveFavorite(index, index + offset);
  });

  item.addEventListener('dragstart', (event) => {
    item.classList.add('dragging');
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', '');
  });
  item.addEventListener('dragend', () => {
    item.classList.remove('dragging');
    item.draggable = false;
    const order = [...list.children].map((child) => favorites[Number(child.dataset.index)]);
    if (order.some((fav, i) => fav !== favorites[i])) {
      favorites = order;
      saveFavorites();
    }
    render();
  });

  const text = document.createElement('span');
  text.className = 'param-text';
  text.append(renderFavoriteField(index, 'key'), ':', renderFavoriteField(index, 'value'));

  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'param-remove';
  remove.textContent = '×';
  remove.title = t('deleteFavorite', pair.key);
  remove.setAttribute('aria-label', t('deleteFavoriteAria', pair.key));
  remove.addEventListener('click', () => {
    favorites.splice(index, 1);
    saveFavorites();
    render();
  });

  item.append(handle, text, remove);
  return item;
}

function moveFavorite(from, to) {
  if (to < 0 || to >= favorites.length) return;
  const [moved] = favorites.splice(from, 1);
  favorites.splice(to, 0, moved);
  saveFavorites();
  render();
  app.querySelectorAll('.favorites-edit .drag-handle')[to]?.focus();
}

// Same editing behavior as URL params: Enter/blur saves, Escape reverts, a name can't be empty.
function renderFavoriteField(index, part) {
  const input = document.createElement('input');
  input.type = 'text';
  input.className = `param-field param-${part}`;
  input.value = favorites[index][part];
  input.spellcheck = false;
  input.setAttribute('aria-label', part === 'key' ? t('favoriteNameAria') : t('favoriteValueAria', favorites[index].key));

  // The value as it was when the field got focus, for Escape.
  let original = favorites[index][part];
  input.addEventListener('focus', () => {
    original = favorites[index][part];
  });

  // Save while typing; an empty name isn't stored, and blur puts the last name back.
  input.addEventListener('input', () => {
    const next = part === 'key' ? input.value.trim() : input.value;
    if (part === 'key' && !next) return;
    favorites[index] = { ...favorites[index], [part]: next };
    saveFavoritesSoon();
  });
  input.addEventListener('change', () => {
    input.value = favorites[index][part];
    saveFavorites();
  });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      input.blur();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      favorites[index] = { ...favorites[index], [part]: original };
      input.value = original;
      saveFavorites();
      input.blur();
    }
  });

  return input;
}

function renderFavoriteAddForm() {
  const form = document.createElement('form');
  form.className = 'add favorites-add';

  const keyEl = document.createElement('input');
  keyEl.type = 'text';
  keyEl.className = 'add-key';
  keyEl.placeholder = t('namePlaceholder');
  keyEl.required = true;
  keyEl.spellcheck = false;
  keyEl.setAttribute('aria-label', t('newFavoriteName'));

  const valueEl = document.createElement('input');
  valueEl.type = 'text';
  valueEl.className = 'add-value';
  valueEl.placeholder = t('valuePlaceholder');
  valueEl.spellcheck = false;
  valueEl.setAttribute('aria-label', t('newFavoriteValue'));

  const submit = document.createElement('button');
  submit.type = 'submit';
  submit.className = 'add-submit';
  submit.textContent = t('add');

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const key = keyEl.value.trim();
    if (!key) return;
    favorites.push({ key, value: valueEl.value });
    saveFavorites();
    render();
    app.querySelector('.favorites-add .add-key')?.focus();
  });

  form.append(keyEl, ':', valueEl, submit);
  return form;
}

function renderFavoritesFooter(label, onClick) {
  const footer = document.createElement('div');
  footer.className = 'favorites-footer';

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'favorites-mode';
  button.textContent = label;
  button.addEventListener('click', onClick);

  footer.append(button);
  return footer;
}
