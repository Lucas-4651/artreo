'use strict';

const { t } = require('./i18n');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const URL_RE = /^https?:\/\/[^\s.]+\.[^\s]{2,}$/i;

/**
 * Validation minimale, sans dépendance.
 * schema = { champ: ['required', ['max', 80]] }
 */
function validate(input = {}, schema = {}, lang = 'fr') {
  const values = {};
  const errors = {};

  for (const [field, rules] of Object.entries(schema)) {
    const list = Array.isArray(rules) ? rules : [rules];
    const required = list.some((r) => (Array.isArray(r) ? r[0] : r) === 'required');

    let raw = input[field];
    if (Array.isArray(raw)) raw = raw[0];
    let value = typeof raw === 'string' ? raw.trim() : raw ?? '';

    if (!required && (value === '' || value === null || value === undefined)) {
      values[field] = '';
      continue;
    }

    let error = null;
    for (const rule of list) {
      const [name, arg] = Array.isArray(rule) ? rule : [rule];
      switch (name) {
        case 'required':
          if (value === '' || value === null || value === undefined) error = t(lang, 'err.required');
          break;
        case 'email':
          if (!EMAIL_RE.test(String(value))) error = t(lang, 'err.email');
          break;
        case 'min':
          if (String(value).length < arg) error = t(lang, 'err.min', { n: arg });
          break;
        case 'max':
          if (String(value).length > arg) error = t(lang, 'err.max', { n: arg });
          break;
        case 'int': {
          const n = Number(String(value).replace(/\s/g, ''));
          if (!Number.isInteger(n)) error = t(lang, 'err.number');
          else value = n;
          break;
        }
        case 'number': {
          const n = Number(String(value).replace(/\s/g, '').replace(',', '.'));
          if (!Number.isFinite(n)) error = t(lang, 'err.number');
          else value = n;
          break;
        }
        case 'url':
          if (value && !URL_RE.test(String(value))) error = t(lang, 'err.url');
          break;
        case 'in':
          if (!arg.includes(value)) error = t(lang, 'err.generic');
          break;
        default:
          break;
      }
      if (error) break;
    }

    if (error) errors[field] = error;
    else values[field] = value;
  }

  return { ok: Object.keys(errors).length === 0, values, errors };
}

const clampInt = (value, min, max, fallback = 0) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(n)));
};

module.exports = { validate, clampInt };
