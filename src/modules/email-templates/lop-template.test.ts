import { describe, expect, it } from 'vitest';
import { normalizeLegacyLopTableTemplate } from './lop-template';

describe('normalizeLegacyLopTableTemplate', () => {
  it('replaces a legacy placeholder inside its details table', () => {
    const template = '<h3>Details</h3><table><thead><tr><th>Name</th></tr></thead><tbody>{{employee_lop_rows}}</tbody></table><h3>Action</h3>';

    expect(normalizeLegacyLopTableTemplate(template)).toBe(
      '<h3>Details</h3>{{employee_lop_table}}<h3>Action</h3>'
    );
  });

  it('repairs a placeholder moved before the table by the HTML editor', () => {
    const template = '<h3>Details</h3>{{employee_lop_rows}}<table><thead><tr><th>Name</th></tr></thead><tbody></tbody></table><h3>Action</h3>';

    expect(normalizeLegacyLopTableTemplate(template)).toBe(
      '<h3>Details</h3>{{employee_lop_table}}<h3>Action</h3>'
    );
  });
});
