class AppError extends Error {
  constructor(message, statusCode = 500, code = 'INTERNAL_ERROR', details = null) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

/**
 * Unwrap ZCQL rows which Catalyst wraps under { [tableName]: { ... } }.
 */
function unwrapZcql(rows, tableName) {
  if (!Array.isArray(rows)) return [];
  return rows.map((row) => row[tableName]).filter(Boolean);
}

function extractCount(rows, tableName) {
  const row = unwrapZcql(rows, tableName)[0];
  if (!row) return 0;
  if (row.total !== undefined) return Number(row.total) || 0;
  if (row['COUNT(ROWID)'] !== undefined) return Number(row['COUNT(ROWID)']) || 0;
  const firstVal = Object.values(row)[0];
  return Number(firstVal) || 0;
}

/**
 * Validate and return a numeric 64-bit ID string without losing precision.
 */
function safeId(value) {
  const str = String(value ?? '').trim();
  if (!/^\d+$/.test(str)) {
    throw new AppError('Invalid record identifier', 400, 'INVALID_ID');
  }
  return str;
}

/**
 * Escape single quotes and backslashes for safe ZCQL string literals.
 */
function escapeZcql(value) {
  return String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'");
}

/**
 * Parse Catalyst Data Store datetime (YYYY-MM-DD HH:mm:ss), datetime-local, or ISO string to Date.
 */
function parseDateTime(value) {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;

  const raw = String(value).trim();
  // Support DD/MM/YYYY or DD-MM-YYYY with optional HH:mm(:ss)
  const dmyMatch = raw.match(/^(\d{2})[/-](\d{2})[/-](\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
  if (dmyMatch) {
    const [, dd, mm, yyyy, hh = '0', min = '0', ss = '0'] = dmyMatch;
    const d = new Date(Number(yyyy), Number(mm) - 1, Number(dd), Number(hh), Number(min), Number(ss));
    return Number.isNaN(d.getTime()) ? null : d;
  }

  const normalized = raw.includes('T') ? raw : raw.replace(' ', 'T');
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Format Date or datetime string to Catalyst Data Store datetime format: YYYY-MM-DD HH:mm:ss
 */
function formatDateTime(input = new Date()) {
  const date = parseDateTime(input);
  if (!date) {
    throw new AppError('Invalid datetime value', 400, 'INVALID_DATETIME');
  }
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

/**
 * Execute a paginated ZCQL query beyond the 300-row limit.
 */
async function fetchAllZcql(zcql, baseQuery, tableName) {
  const PAGE_SIZE = 300;
  let offset = 0;
  let results = [];

  while (true) {
    const batch = await zcql.executeZCQLQuery(`${baseQuery} LIMIT ${offset}, ${PAGE_SIZE}`);
    const unwrapped = unwrapZcql(batch, tableName);
    if (unwrapped.length === 0) break;
    results = results.concat(unwrapped);
    if (unwrapped.length < PAGE_SIZE) break;
    offset += PAGE_SIZE;
  }

  return results;
}

module.exports = {
  AppError,
  unwrapZcql,
  extractCount,
  safeId,
  escapeZcql,
  formatDateTime,
  parseDateTime,
  fetchAllZcql
};
