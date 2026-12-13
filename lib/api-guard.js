'use strict';
// Guardas compartilhadas das APIs publicas: origem, tipo, tamanho e erros genericos.
const OFFICIAL = /^https:\/\/(www\.)?obrasilmudadeimposto\.com\.br$/;
const PREVIEW = /^https:\/\/[a-z0-9-]+\.vercel\.app$/i;

function originAllowed(req, { required = true } = {}) {
  const origin = String(req.headers?.origin || '');
  if (!origin) return !required;
  return OFFICIAL.test(origin) || PREVIEW.test(origin);
}
function isJson(req) {
  return /^application\/json\b/i.test(String(req.headers?.['content-type'] || ''));
}
function bodyTooLarge(req, maxBytes) {
  const declared = Number(req.headers?.['content-length'] || 0);
  if (declared > maxBytes) return true;
  if (typeof req.body === 'string') return Buffer.byteLength(req.body) > maxBytes;
  if (req.body && typeof req.body === 'object') {
    try { return Buffer.byteLength(JSON.stringify(req.body)) > maxBytes; } catch (_) { return true; }
  }
  return false;
}
function parseBody(req) {
  if (!req.body) return {};
  if (typeof req.body === 'string') {
    try { const v = JSON.parse(req.body); return v && typeof v === 'object' ? v : {}; }
    catch (_) { return null; }
  }
  return typeof req.body === 'object' ? req.body : {};
}
// Neutraliza formula injection em planilhas (CSV/Sheets).
function sheetSafe(value, max = 200) {
  let s = String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
  if (/^[=+\-@|%]/.test(s)) s = "'" + s;
  return s;
}
function validCnpjDigits(raw) {
  const d = String(raw || '').replace(/\D/g, '');
  if (d.length !== 14 || /^(\d)\1{13}$/.test(d)) return false;
  const calc = (len) => {
    let sum = 0, weight = len - 7;
    for (let i = 0; i < len; i++) { sum += Number(d[i]) * weight--; if (weight < 2) weight = 9; }
    const r = sum % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return calc(12) === Number(d[12]) && calc(13) === Number(d[13]);
}
async function fetchWithTimeout(url, init = {}, timeoutMs = 6000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try { return await fetch(url, { ...init, signal: ctrl.signal }); }
  finally { clearTimeout(timer); }
}
module.exports = { originAllowed, isJson, bodyTooLarge, parseBody, sheetSafe, validCnpjDigits, fetchWithTimeout };
