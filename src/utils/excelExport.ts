import JSZip from 'jszip';
import { saveOrShareFile } from './platformBridge';

export type ExcelCellValue = string | number;

export interface ExcelWorksheetInput {
  sheetName: string;
  titleRows?: ExcelCellValue[][];
  headers: string[];
  rows: ExcelCellValue[][];
  footerRow?: ExcelCellValue[];
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function toColLetter(colIndexZeroBased: number): string {
  let n = colIndexZeroBased + 1;
  let result = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

function buildCellXml(
  rowIndexOneBased: number,
  colIndexZeroBased: number,
  val: ExcelCellValue,
  styleIndex: number
): string {
  const ref = `${toColLetter(colIndexZeroBased)}${rowIndexOneBased}`;
  if (typeof val === 'number' && Number.isFinite(val)) {
    return `<c r="${ref}" s="${styleIndex}"><v>${val}</v></c>`;
  }
  const text = escapeXml(String(val ?? ''));
  return `<c r="${ref}" t="inlineStr" s="${styleIndex}"><is><t xml:space="preserve">${text}</t></is></c>`;
}

export async function buildXlsxBuffer(input: ExcelWorksheetInput): Promise<Uint8Array> {
  const zip = new JSZip();

  const safeSheetName =
    input.sheetName.replace(/[\\/?*[\]:]/g, ' ').trim().slice(0, 31) || 'Summary';

  const rowXmlList: string[] = [];
  let currentRow = 1;

  if (input.titleRows) {
    for (const tRow of input.titleRows) {
      const cells = tRow.map((v, cIdx) => buildCellXml(currentRow, cIdx, v, 1)).join('');
      rowXmlList.push(`<row r="${currentRow}">${cells}</row>`);
      currentRow += 1;
    }
  }

  // Header row (style 2 = bold Mint header)
  const headerCells = input.headers
    .map((h, cIdx) => buildCellXml(currentRow, cIdx, h, 2))
    .join('');
  rowXmlList.push(`<row r="${currentRow}">${headerCells}</row>`);
  currentRow += 1;

  // Data rows (style 0 = normal)
  for (const dataRow of input.rows) {
    const cells = dataRow
      .map((v, cIdx) => buildCellXml(currentRow, cIdx, v, 0))
      .join('');
    rowXmlList.push(`<row r="${currentRow}">${cells}</row>`);
    currentRow += 1;
  }

  // Footer Grand Total row (style 2 = bold Mint footer)
  if (input.footerRow) {
    const footerCells = input.footerRow
      .map((v, cIdx) => buildCellXml(currentRow, cIdx, v, 2))
      .join('');
    rowXmlList.push(`<row r="${currentRow}">${footerCells}</row>`);
  }

  const colCount = Math.max(input.headers.length, 1);
  const colsXml = Array.from({ length: colCount }, (_, idx) => {
    const width = idx === 2 ? 24 : idx === 0 ? 8 : 15;
    return `<col min="${idx + 1}" max="${idx + 1}" width="${width}" customWidth="1"/>`;
  }).join('');

  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-package.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`
  );

  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`
  );

  zip.file(
    'xl/workbook.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="${escapeXml(safeSheetName)}" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`
  );

  zip.file(
    'xl/_rels/workbook.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`
  );

  zip.file(
    'xl/styles.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FF0F3D38"/><name val="Calibri"/></font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFECFDF5"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFB8D4CB"/></left>
      <right style="thin"><color rgb="FFB8D4CB"/></right>
      <top style="thin"><color rgb="FFB8D4CB"/></top>
      <bottom style="thin"><color rgb="FFB8D4CB"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="3">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0"/>
  </cellXfs>
</styleSheet>`
  );

  zip.file(
    'xl/worksheets/sheet1.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <cols>${colsXml}</cols>
  <sheetData>${rowXmlList.join('')}</sheetData>
</worksheet>`
  );

  return zip.generateAsync({ type: 'uint8array' });
}

export async function exportWorksheetToExcel(
  input: ExcelWorksheetInput,
  fileName: string
): Promise<void> {
  const buffer = await buildXlsxBuffer(input);
  const outName = fileName.endsWith('.xlsx') ? fileName : `${fileName}.xlsx`;
  await saveOrShareFile({
    fileName: outName,
    data: buffer,
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}
