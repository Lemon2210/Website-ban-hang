// Tạo CSV chuẩn (UTF-8 BOM để Excel đọc đúng tiếng Việt).
const escapeCsvCell = (value) => {
  const text = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(text) || text.startsWith('=') || text.startsWith('+') || text.startsWith('-') || text.startsWith('@')) {
    // Chặn formula injection trong Excel và escape dấu nháy.
    const safe = text.startsWith('=') || text.startsWith('+') || text.startsWith('-') || text.startsWith('@') ? `'${text}` : text;
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return text;
};

const toCsv = (headers, rows) => {
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(escapeCsvCell).join(','));
  }
  return `\uFEFF${lines.join('\r\n')}`;
};

const sendCsv = (res, filename, headers, rows) => {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.status(200).send(toCsv(headers, rows));
};

// Ghi CSV theo luồng để không giữ toàn bộ báo cáo trong RAM.
const streamCsv = async (res, filename, headers, rowsIterable) => {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.status(200);
  res.write(`\uFEFF${headers.map(escapeCsvCell).join(',')}\r\n`);
  const writeLine = (line) => new Promise((resolve) => {
    if (res.write(line)) resolve();
    else res.once('drain', resolve);
  });
  for await (const row of rowsIterable) {
    await writeLine(`${row.map(escapeCsvCell).join(',')}\r\n`);
  }
  res.end();
};

module.exports = { toCsv, sendCsv, streamCsv, escapeCsvCell };
