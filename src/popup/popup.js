// Popup: lists the active tab's query params and lets the user edit, add and remove them.

const app = document.getElementById('app');

const MAX_CLIPBOARD_LENGTH = 2000;
const MAX_SUGGESTIONS = 10;

let tab;
// The tab's URL as last applied.
let url;
// Pending edits, applied to the tab in one navigation. See draftFromUrl().
let draft = [];
// Params parsed from the clipboard when the popup opened, as { key, value }.
let suggestions = [];

// Split the raw query into segments so untouched params keep their original encoding.
function parseSegments(search) {
  const query = search.startsWith('?') ? search.slice(1) : search;
  return query ? query.split('&').filter(Boolean) : [];
}

function decode(part) {
  try {
    return decodeURIComponent(part.replace(/\+/g, ' '));
  } catch {
    return part;
  }
}

function splitSegment(segment) {
  const eq = segment.indexOf('=');
  if (eq === -1) return { key: decode(segment), value: '' };
  return { key: decode(segment.slice(0, eq)), value: decode(segment.slice(eq + 1)) };
}

// Recognizes "key=value", "a=1&b=2" (optionally starting with "?") and "key: value".
// Anything else, including full URLs and multi-line text, yields no suggestions.
function parseClipboard(text) {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > MAX_CLIPBOARD_LENGTH || /[\r\n]/.test(trimmed)) return [];
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)) return [];

  const query = trimmed.startsWith('?') ? trimmed.slice(1) : trimmed;
  if (query.includes('=')) {
    const pairs = [];
    for (const segment of query.split('&').filter(Boolean)) {
      const eq = segment.indexOf('=');
      if (eq <= 0) return [];
      const pair = splitSegment(segment);
      if (!pair.key.trim() || /\s/.test(pair.key)) return [];
      pairs.push(pair);
    }
    return pairs.slice(0, MAX_SUGGESTIONS);
  }

  // Colon form is stricter (no spaces in the value) so ordinary prose like "Note: see below" is ignored.
  const match = /^([^\s:=&?#]+)\s*:\s*(\S+)$/.exec(trimmed);
  return match ? [{ key: match[1], value: match[2] }] : [];
}

// execCommand('paste') works in extension pages with "clipboardRead" and, unlike
// navigator.clipboard.readText(), doesn't fail when the popup isn't focused yet.
function pasteFromClipboard() {
  const sink = document.createElement('textarea');
  sink.className = 'clipboard-sink';
  document.body.append(sink);
  sink.focus();
  const ok = document.execCommand('paste');
  const text = sink.value;
  sink.remove();
  return ok ? text : null;
}

async function readClipboardSuggestions() {
  try {
    const text = pasteFromClipboard() ?? (await navigator.clipboard.readText());
    return parseClipboard(text);
  } catch (error) {
    console.warn('URL Params: could not read clipboard', error);
    return [];
  }
}

// Rows of the draft, in URL order: { raw, key, value, removed }.
// `raw` is the segment as it appears in the applied URL, or null for a row added in the popup.
function draftFromUrl() {
  return parseSegments(url.search).map((raw) => ({ raw, ...splitSegment(raw), removed: false }));
}

function rowStatus(row) {
  if (row.removed) return 'removed';
  if (row.raw === null) return 'new';
  const original = splitSegment(row.raw);
  return row.key !== original.key || row.value !== original.value ? 'changed' : '';
}

// Only the edited half of a segment is re-encoded; the other half keeps its raw form.
function rowToSegment(row) {
  if (row.raw === null) return `${encodeURIComponent(row.key)}=${encodeURIComponent(row.value)}`;

  const original = splitSegment(row.raw);
  const eq = row.raw.indexOf('=');
  let rawKey = eq === -1 ? row.raw : row.raw.slice(0, eq);
  let rawValue = eq === -1 ? null : row.raw.slice(eq + 1);
  if (row.key !== original.key) rawKey = encodeURIComponent(row.key);
  if (row.value !== original.value) rawValue = encodeURIComponent(row.value);
  return rawValue === null ? rawKey : `${rawKey}=${rawValue}`;
}

function draftHref() {
  const next = new URL(url.href);
  const segments = draft.filter((row) => !row.removed).map(rowToSegment);
  next.search = segments.length ? `?${segments.join('&')}` : '';
  return next.href;
}

function changeCount() {
  return draft.filter((row) => rowStatus(row) !== '').length;
}

// JSON-encoded { key, value } pairs the draft will keep, to mark suggestions/favorites already present.
function draftPairs() {
  return new Set(draft.filter((row) => !row.removed).map(({ key, value }) => JSON.stringify({ key, value })));
}

function render() {
  app.replaceChildren();

  if (!url) {
    app.append(renderEmpty(t('cannotReadUrl')));
    return;
  }

  const existing = draftPairs();

  const visibleSuggestions = suggestions.filter((pair) => !existing.has(JSON.stringify(pair)));
  if (visibleSuggestions.length) app.append(renderSuggestions(visibleSuggestions));

  const kept = draft.filter((row) => !row.removed).length;
  app.append(renderListHeader(kept));
  if (favoritesMode !== 'closed') app.append(renderFavorites(existing));

  if (draft.length) {
    const list = document.createElement('ul');
    list.className = 'params';
    for (const row of draft) list.append(renderRow(row));
    app.append(list);
  }

  app.append(renderAddForm(), renderApplyBar());
  refreshDirtyState();
}

function renderRow(row) {
  const item = document.createElement('li');
  item.className = 'param';
  item.rowRef = row;

  const text = document.createElement('span');
  text.className = 'param-text';

  const keyEl = renderField(row, 'key');
  const valueEl = renderField(row, 'value');
  keyEl.disabled = valueEl.disabled = row.removed;

  const action = document.createElement('button');
  action.type = 'button';
  action.className = 'param-remove';

  const labelFor = (name) => {
    keyEl.setAttribute('aria-label', t('paramNameAria', name));
    valueEl.setAttribute('aria-label', t('paramValueAria', name));
    action.title = t(row.removed ? 'restoreParam' : 'removeParam', name);
    action.setAttribute('aria-label', action.title);
  };
  labelFor(row.key);
  keyEl.addEventListener('input', () => labelFor(keyEl.value || row.key));

  if (row.removed) {
    action.textContent = '↺';
    action.addEventListener('click', () => {
      row.removed = false;
      render();
    });
  } else {
    action.textContent = '×';
    action.addEventListener('click', () => {
      // A row added in the popup has nothing to restore, so it's dropped outright.
      if (row.raw === null) draft.splice(draft.indexOf(row), 1);
      else row.removed = true;
      render();
    });
  }

  text.append(keyEl, ':', valueEl);
  item.append(text, renderCopyButton(row), action);
  return item;
}

const COPY_ICON =
  '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5">' +
  '<rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M10.5 5.5V3.5a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2"/></svg>';
const COPIED_FEEDBACK_MS = 1200;

// Copies the row as it will appear in the URL ("key=value", URL-encoded), including unapplied edits.
function renderCopyButton(row) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'param-remove param-copy';
  button.innerHTML = COPY_ICON;
  button.disabled = row.removed;
  button.title = t('copyParam');
  button.setAttribute('aria-label', t('copyParamAria', row.key));

  let resetTimer;
  button.addEventListener('click', async () => {
    const copied = await copyText(rowToSegment(row));
    clearTimeout(resetTimer);
    button.textContent = copied ? '✓' : '!';
    button.classList.toggle('is-copied', copied);
    button.title = t(copied ? 'copied' : 'copyFailed');
    resetTimer = setTimeout(() => {
      button.innerHTML = COPY_ICON;
      button.classList.remove('is-copied');
      button.title = t('copyParam');
    }, COPIED_FEEDBACK_MS);
  });

  return button;
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (error) {
    // Fallback for when the popup lost focus, which makes the async clipboard API reject.
    const sink = document.createElement('textarea');
    sink.className = 'clipboard-sink';
    sink.value = text;
    document.body.append(sink);
    sink.select();
    const ok = document.execCommand('copy');
    sink.remove();
    if (!ok) console.warn('URL Params: could not copy', error);
    return ok;
  }
}

// Inline-editable name or value of a draft row. Edits update the draft as you type;
// Enter applies all changes, Escape reverts this field to what it was when focused.
function renderField(row, part) {
  const input = document.createElement('input');
  input.type = 'text';
  input.className = `param-field param-${part}`;
  input.value = row[part];
  input.title = row[part];
  input.spellcheck = false;

  let original = row[part];
  input.addEventListener('focus', () => {
    original = row[part];
  });
  input.addEventListener('input', () => {
    const next = part === 'key' ? input.value.trim() : input.value;
    // A param needs a name: an empty name isn't stored, and blur puts the last one back.
    if (part === 'key' && !next) return;
    row[part] = next;
    input.title = next;
    refreshDirtyState();
  });
  input.addEventListener('change', () => {
    input.value = row[part];
  });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      input.value = row[part];
      applyChanges();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      row[part] = original;
      input.value = original;
      input.title = original;
      refreshDirtyState();
      input.blur();
    }
  });

  return input;
}

// Updates row highlights and the apply bar in place, so typing doesn't lose focus to a re-render.
function refreshDirtyState() {
  for (const item of app.querySelectorAll('.params > .param')) {
    const status = rowStatus(item.rowRef);
    item.classList.toggle('is-new', status === 'new');
    item.classList.toggle('is-changed', status === 'changed');
    item.classList.toggle('is-removed', status === 'removed');
  }

  const bar = app.querySelector('.apply-bar');
  if (!bar) return;
  const count = changeCount();
  bar.hidden = count === 0;
  bar.querySelector('.apply-count').textContent = tPlural('changes', count);
}

function renderApplyBar() {
  const bar = document.createElement('div');
  bar.className = 'apply-bar';

  const count = document.createElement('span');
  count.className = 'apply-count';

  const discard = document.createElement('button');
  discard.type = 'button';
  discard.className = 'apply-discard';
  discard.textContent = t('discard');
  discard.addEventListener('click', () => {
    draft = draftFromUrl();
    render();
  });

  const apply = document.createElement('button');
  apply.type = 'button';
  apply.className = 'apply-submit';
  apply.textContent = t('apply');
  apply.title = t('applyTitle', navigator.platform.startsWith('Mac') ? '⌘' : 'Ctrl');
  apply.addEventListener('click', applyChanges);

  bar.append(count, discard, apply);
  return bar;
}

function renderListHeader(count) {
  const header = document.createElement('div');
  header.className = 'params-header';

  const title = document.createElement('span');
  title.textContent = count === 0 ? t('paramsNone') : tPlural('params', count);

  const actions = document.createElement('span');
  actions.className = 'params-actions';
  actions.append(renderFavoritesToggle());

  if (count > 0) {
    const removeAll = document.createElement('button');
    removeAll.type = 'button';
    removeAll.className = 'remove-all';
    removeAll.textContent = t('removeAll');
    removeAll.addEventListener('click', removeAllParams);
    actions.append(removeAll);
  }

  header.append(title, actions);
  return header;
}

function renderSuggestions(visible) {
  const section = document.createElement('section');
  section.className = 'suggest';

  const header = document.createElement('div');
  header.className = 'suggest-header';

  const title = document.createElement('span');
  title.textContent = t('fromClipboard');

  const actions = document.createElement('span');
  actions.className = 'suggest-actions';

  if (visible.length > 1) {
    const addAll = document.createElement('button');
    addAll.type = 'button';
    addAll.className = 'suggest-add';
    addAll.textContent = t('addAll');
    addAll.addEventListener('click', () => addParams(visible));
    actions.append(addAll);
  }

  const dismiss = document.createElement('button');
  dismiss.type = 'button';
  dismiss.className = 'param-remove';
  dismiss.textContent = '×';
  dismiss.title = t('dismiss');
  dismiss.setAttribute('aria-label', t('dismissAria'));
  dismiss.addEventListener('click', () => {
    suggestions = [];
    render();
  });
  actions.append(dismiss);

  header.append(title, actions);

  const list = document.createElement('ul');
  list.className = 'suggest-list';

  for (const pair of visible) {
    const item = document.createElement('li');
    item.className = 'suggest-item';

    const text = document.createElement('span');
    text.className = 'param-text';
    text.title = `${pair.key}=${pair.value}`;

    const keyEl = document.createElement('span');
    keyEl.className = 'param-key';
    keyEl.textContent = pair.key;

    const valueEl = document.createElement('span');
    valueEl.className = 'suggest-value';
    valueEl.textContent = pair.value;

    text.append(keyEl, ':', valueEl);

    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'suggest-add';
    add.textContent = t('add');
    add.setAttribute('aria-label', t('addParamAria', pair.key));
    add.addEventListener('click', () => addParams([pair]));

    item.append(text, add);
    list.append(item);
  }

  section.append(header, list);
  return section;
}

function renderEmpty(message) {
  const empty = document.createElement('p');
  empty.className = 'empty';
  empty.textContent = message;
  return empty;
}

function renderAddForm() {
  const form = document.createElement('form');
  form.className = 'add';

  const keyEl = document.createElement('input');
  keyEl.type = 'text';
  keyEl.className = 'add-key';
  keyEl.placeholder = t('namePlaceholder');
  keyEl.required = true;
  keyEl.spellcheck = false;
  keyEl.setAttribute('aria-label', t('newParamName'));

  const valueEl = document.createElement('input');
  valueEl.type = 'text';
  valueEl.className = 'add-value';
  valueEl.placeholder = t('valuePlaceholder');
  valueEl.spellcheck = false;
  valueEl.setAttribute('aria-label', t('newParamValue'));

  const submit = document.createElement('button');
  submit.type = 'submit';
  submit.className = 'add-submit';
  submit.textContent = t('add');

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const key = keyEl.value.trim();
    if (!key) return;
    addParams([{ key, value: valueEl.value }]);
    // Keep focus in the form so several params can be added in a row.
    app.querySelector('.add-key')?.focus();
  });

  form.append(keyEl, ':', valueEl, submit);
  return form;
}

function addParams(pairs) {
  for (const { key, value } of pairs) draft.push({ raw: null, key, value, removed: false });
  render();
}

// Rows from the URL stay visible as removed (restorable); rows added in the popup are dropped.
function removeAllParams() {
  draft = draft.filter((row) => row.raw !== null).map((row) => ({ ...row, removed: true }));
  render();
}

async function applyChanges() {
  const href = draftHref();
  if (href !== url.href) {
    await chrome.tabs.update(tab.id, { url: href });
    url = new URL(href);
  }
  draft = draftFromUrl();
  render();
}

document.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && (event.metaKey || event.ctrlKey) && url) {
    event.preventDefault();
    applyChanges();
  }
});

async function init() {
  [[tab], suggestions, favorites] = await Promise.all([
    chrome.tabs.query({ active: true, currentWindow: true }),
    readClipboardSuggestions(),
    loadFavorites(),
  ]);
  try {
    url = tab?.url ? new URL(tab.url) : null;
  } catch {
    url = null;
  }
  if (url) draft = draftFromUrl();
  render();
}

init();
