import { describe, expect, it } from 'vitest';
import {
  buildLeaveImportSampleWorkbook,
  parseLeaveImportWorkbook
} from '@/modules/leave-import/leave-import.service';

describe('leave import workbook', () => {
  it('builds a parseable sample workbook with the expected header sheet', () => {
    const workbook = buildLeaveImportSampleWorkbook();
    const rows = parseLeaveImportWorkbook(workbook);

    expect(rows).toHaveLength(0);
  });
});
