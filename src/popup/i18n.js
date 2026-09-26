// UI strings come from _locales/<lang>/messages.json. Chrome picks the locale from its UI
// language and falls back to "en" (default_locale) for missing languages or messages.

const uiLanguage = chrome.i18n.getUILanguage();
const pluralRules = new Intl.PluralRules(uiLanguage);

function t(name, ...substitutions) {
  return chrome.i18n.getMessage(name, substitutions.map(String)) || name;
}

// chrome.i18n has no plurals: messages are stored as `${base}_${category}` using
// Intl.PluralRules categories (English: one/other; Russian: one/few/many/other).
function tPlural(base, count) {
  return chrome.i18n.getMessage(`${base}_${pluralRules.select(count)}`, [String(count)]) || t(`${base}_other`, count);
}

document.documentElement.lang = uiLanguage;
document.title = t('extName');
