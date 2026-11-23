const LEGACY_ROWS_TOKEN = '{{employee_lop_rows}}';
const TABLE_TOKEN = '{{employee_lop_table}}';

export const normalizeLegacyLopTableTemplate = (template: string) => {
  const tokenIndex = template.indexOf(LEGACY_ROWS_TOKEN);

  if (tokenIndex < 0) {
    return template;
  }

  const lowerTemplate = template.toLowerCase();
  const tableStartBeforeToken = lowerTemplate.lastIndexOf('<table', tokenIndex);
  const tableEndBeforeToken = lowerTemplate.lastIndexOf('</table>', tokenIndex);

  if (tableStartBeforeToken > tableEndBeforeToken) {
    const tableEndAfterToken = lowerTemplate.indexOf('</table>', tokenIndex);
    if (tableEndAfterToken >= 0) {
      return `${template.slice(0, tableStartBeforeToken)}${TABLE_TOKEN}${template.slice(tableEndAfterToken + '</table>'.length)}`;
    }
  }

  const tableStartAfterToken = lowerTemplate.indexOf('<table', tokenIndex + LEGACY_ROWS_TOKEN.length);
  const tableEndAfterToken = tableStartAfterToken >= 0
    ? lowerTemplate.indexOf('</table>', tableStartAfterToken)
    : -1;

  if (tableStartAfterToken >= 0 && tableEndAfterToken >= 0) {
    return `${template.slice(0, tokenIndex)}${TABLE_TOKEN}${template.slice(tableEndAfterToken + '</table>'.length)}`;
  }

  return template.replace(LEGACY_ROWS_TOKEN, TABLE_TOKEN);
};
