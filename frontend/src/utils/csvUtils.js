import { REQUIRED_BULK_COLUMNS } from './constants';

/**
 * Parse a single CSV line supporting quoted values.
 */
function parseCsvLine(line) {
  const values = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      values.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  values.push(current.trim());
  return values;
}

/**
 * Parse CSV text and validate required Telco columns and preview rows.
 */
export function parseAndValidateCsv(csvText, maxPreviewRows = 10) {
  const lines = String(csvText || '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .filter((line) => line.trim().length > 0);

  if (lines.length < 2) {
    return {
      valid: false,
      headers: [],
      missingColumns: REQUIRED_BULK_COLUMNS,
      previewRows: [],
      totalRows: 0,
      rowErrors: ['CSV must contain a header row and at least one customer record.'],
    };
  }

  const headers = parseCsvLine(lines[0]);
  const missingColumns = REQUIRED_BULK_COLUMNS.filter((col) => !headers.includes(col));

  const rowErrors = [];
  const previewRows = [];
  const totalRows = lines.length - 1;

  for (let idx = 1; idx < lines.length; idx += 1) {
    const cells = parseCsvLine(lines[idx]);
    if (cells.length !== headers.length) {
      rowErrors.push(`Row ${idx}: expected ${headers.length} columns, found ${cells.length}.`);
      continue;
    }

    const rowObj = {};
    headers.forEach((h, i) => {
      rowObj[h] = cells[i];
    });

    if (!rowObj.customerID) {
      rowErrors.push(`Row ${idx}: missing customerID.`);
    }
    if (rowObj.tenure !== undefined && (rowObj.tenure === '' || Number.isNaN(Number(rowObj.tenure)))) {
      rowErrors.push(`Row ${idx}: invalid numeric tenure "${rowObj.tenure}".`);
    }
    if (
      rowObj.MonthlyCharges !== undefined &&
      (rowObj.MonthlyCharges === '' || Number.isNaN(Number(rowObj.MonthlyCharges)))
    ) {
      rowErrors.push(`Row ${idx}: invalid numeric MonthlyCharges "${rowObj.MonthlyCharges}".`);
    }

    if (previewRows.length < maxPreviewRows) {
      previewRows.push(rowObj);
    }
  }

  return {
    valid: missingColumns.length === 0 && rowErrors.length === 0,
    headers,
    missingColumns,
    previewRows,
    totalRows,
    rowErrors,
  };
}

export function buildSampleCsvContent() {
  const headers = REQUIRED_BULK_COLUMNS.join(',');
  const sampleRows = [
    'CUST-1001,Female,0,Yes,No,6,Yes,No,Fiber optic,No,No,No,No,Yes,Yes,Month-to-month,Yes,Electronic check,89.10,534.60',
    'CUST-1002,Male,0,Yes,Yes,48,Yes,Yes,DSL,Yes,Yes,Yes,Yes,No,No,Two year,No,Bank transfer (automatic),64.50,3096.00',
    'CUST-1003,Female,1,No,No,2,Yes,No,Fiber optic,No,No,No,No,No,No,Month-to-month,Yes,Electronic check,70.70,151.65',
  ];
  return [headers, ...sampleRows].join('\n');
}

export function exportRecordsToCsv(rows, filename = 'churniq_bulk_results.csv') {
  if (!rows || rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const escape = (val) => {
    const str = String(val ?? '');
    return str.includes(',') || str.includes('"') || str.includes('\n')
      ? `"${str.replace(/"/g, '""')}"`
      : str;
  };
  const csv = [
    headers.join(','),
    ...rows.map((row) => headers.map((h) => escape(row[h])).join(',')),
  ].join('\n');

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
