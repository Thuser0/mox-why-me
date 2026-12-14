const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const PHONE = /\+?\d(?:[\s\-()]?\d){9,}/g;

export function maskPersonal(text: string): string {
  return text.replace(EMAIL, '[скрыто]').replace(PHONE, '[скрыто]');
}

export function clipText(text: string, limit: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= limit) return clean;
  if (limit < 1) return '';
  return `${clean.slice(0, limit - 1).trimEnd()}…`;
}
