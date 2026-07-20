export function csvCell(value: unknown) { return `"${String(value ?? "").replace(/"/g, '""')}"`; }
export function csvDocument(rows: unknown[][]) { return `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`; }
