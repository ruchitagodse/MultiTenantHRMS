import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { applyAssetImport, previewAssetImport } from '@/modules/asset-management';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

const parseCsv = (text: string) => {
  const rows: string[][] = [];
  let current = '';
  let row: string[] = [];
  let inQuotes = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    const next = text[index + 1];

    if (char === '"') {
      if (inQuotes && next === '"') {
        current += '"';
        index += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (char === ',' && !inQuotes) {
      row.push(current);
      current = '';
      continue;
    }

    if ((char === '\n' || char === '\r') && !inQuotes) {
      if (char === '\r' && next === '\n') {
        index += 1;
      }
      row.push(current);
      current = '';
      if (row.some((cell) => cell.trim().length > 0)) {
        rows.push(row);
      }
      row = [];
      continue;
    }

    current += char;
  }

  if (current.length > 0 || row.length > 0) {
    row.push(current);
    if (row.some((cell) => cell.trim().length > 0)) {
      rows.push(row);
    }
  }

  return rows;
};

const convertRowsToImportShape = (csvRows: string[][]) => {
  if (csvRows.length < 2) {
    throw new ValidationError('CSV must contain a header row and at least one data row');
  }

  const headers = csvRows[0].map((value) => value.trim());
  return csvRows.slice(1).map((row, rowIndex) => {
    const values: Record<string, string> = {};
    headers.forEach((header, columnIndex) => {
      if (!header) {
        return;
      }
      values[header] = row[columnIndex] ?? '';
    });
    return {
      rowNumber: rowIndex + 2,
      values
    };
  });
};

export async function POST(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);
    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const formData = await request.formData();
    const modeValue = formData.get('mode');
    const mode = modeValue === 'apply' ? 'apply' : 'preview';
    const importModeValue = formData.get('importMode');
    const importMode =
      importModeValue === 'legacy_csv' ? 'legacy_csv' : 'standard';
    const file = formData.get('file');
    if (!(file instanceof File)) {
      throw new ValidationError('CSV file is required');
    }

    const fileName = file.name.toLowerCase();
    if (!fileName.endsWith('.csv')) {
      throw new ValidationError('Only CSV files are supported');
    }

    const csvText = await file.text();
    const csvRows = parseCsv(csvText);
    const importRows = convertRowsToImportShape(csvRows);
    if (importRows.length === 0) {
      throw new ValidationError('CSV does not contain importable rows');
    }

    if (mode === 'apply') {
      const result = await applyAssetImport(tenant.tenantId, session, importRows, importMode);
      return NextResponse.json(result);
    }

    const preview = await previewAssetImport(tenant.tenantId, session, importRows, importMode);
    return NextResponse.json(preview);
  } catch (error) {
    return toErrorResponse(error);
  }
}
