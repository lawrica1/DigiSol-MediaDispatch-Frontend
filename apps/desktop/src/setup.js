/* Server address setup for the desktop app. The Rust side checks the address again before saving it. */
(function () {
  'use strict';

  var TEXT = {
    en: {
      title: 'Connect to MediaDispatch',
      intro: "Enter the address of your organisation's MediaDispatch. Your administrator can give it to you.",
      label: 'MediaDispatch address',
      hint: 'It starts with https://, for example https://app.your-company.com',
      connect: 'Connect',
      connecting: 'Connecting…',
      foot: 'You can change the address later from the tray icon.',
      empty: 'Enter the address.',
      invalid: 'This is not a web address.',
      https: 'The address must start with https:// (http:// is only allowed for this computer).',
      unreachable: 'MediaDispatch did not answer at this address. Check it and your connection.',
    },
    fr: {
      title: 'Se connecter à MediaDispatch',
      intro:
        "Saisissez l'adresse MediaDispatch de votre organisation. Votre administrateur peut vous la donner.",
      label: 'Adresse MediaDispatch',
      hint: 'Elle commence par https://, par exemple https://app.votre-entreprise.com',
      connect: 'Se connecter',
      connecting: 'Connexion…',
      foot: "Vous pourrez changer l'adresse plus tard depuis l'icône de la barre des tâches.",
      empty: "Saisissez l'adresse.",
      invalid: "Ce n'est pas une adresse web.",
      https: "L'adresse doit commencer par https:// (http:// n'est permis que pour cet ordinateur).",
      unreachable: "MediaDispatch n'a pas répondu à cette adresse. Vérifiez-la ainsi que votre connexion.",
    },
  };

  /** Same rules as the Rust side: https, or http for this computer only; no credentials; origin only. */
  function normalise(raw) {
    var s = String(raw || '').trim();
    if (!s) return { ok: false, reason: 'empty' };
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = 'https://' + s;
    var u;
    try {
      u = new URL(s);
    } catch (e) {
      return { ok: false, reason: 'invalid' };
    }
    var local = u.hostname === 'localhost' || u.hostname === '127.0.0.1' || u.hostname === '[::1]';
    if (u.protocol !== 'https:' && !(u.protocol === 'http:' && local)) return { ok: false, reason: 'https' };
    if (u.username || u.password || !u.hostname) return { ok: false, reason: 'invalid' };
    return { ok: true, url: u.origin };
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { normalise: normalise, TEXT: TEXT };
    return;
  }

  var lang = (navigator.language || 'en').slice(0, 2) === 'fr' ? 'fr' : 'en';
  var t = TEXT[lang];
  document.documentElement.lang = lang;
  document.querySelectorAll('[data-i18n]').forEach(function (el) {
    el.textContent = t[el.getAttribute('data-i18n')];
  });
  document.title = t.title;

  var form = document.getElementById('f');
  var input = document.getElementById('url');
  var err = document.getElementById('err');
  var button = form.querySelector('button');
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var r = normalise(input.value);
    if (!r.ok) {
      err.textContent = t[r.reason];
      input.setAttribute('aria-invalid', 'true');
      input.focus();
      return;
    }
    input.removeAttribute('aria-invalid');
    err.textContent = '';
    button.disabled = true;
    button.textContent = t.connecting;
    window.__TAURI__.core.invoke('set_server', { url: r.url }).catch(function (reason) {
      err.textContent = t[reason] || t.unreachable;
      button.disabled = false;
      button.textContent = t.connect;
    });
  });
  input.focus();
})();
