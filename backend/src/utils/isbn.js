// Normalización y validación de ISBN-10 e ISBN-13 (FR-014)
export function normalizeIsbn(value) {
  return String(value ?? '')
    .replace(/[\s-]/g, '')
    .toUpperCase();
}

function isValidIsbn10(isbn) {
  if (!/^\d{9}[\dX]$/.test(isbn)) return false;
  const sum = [...isbn].reduce((acc, char, index) => {
    const digit = char === 'X' ? 10 : Number(char);
    return acc + digit * (10 - index);
  }, 0);
  return sum % 11 === 0;
}

function isValidIsbn13(isbn) {
  if (!/^\d{13}$/.test(isbn)) return false;
  const sum = [...isbn].reduce((acc, char, index) => acc + Number(char) * (index % 2 ? 3 : 1), 0);
  return sum % 10 === 0;
}

export function isValidIsbn(value) {
  const isbn = normalizeIsbn(value);
  return isbn.length === 10 ? isValidIsbn10(isbn) : isValidIsbn13(isbn);
}
