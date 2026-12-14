import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import { saveOrShareFile } from './platformBridge';

/**
 * Exports a DOM element (containing Hindi Devanagari + English text) as a crisp A4 PDF.
 * Uses clean canvas-height slicing without bleed-over onto margins.
 */
export async function exportElementToPdf(
  element: HTMLElement,
  fileName: string,
  orientation: 'portrait' | 'landscape' = 'portrait'
): Promise<void> {
  const dataUrl = await toPng(element, {
    backgroundColor: '#ffffff',
    pixelRatio: 2,
    cacheBust: true,
  });

  const img = new Image();
  img.src = dataUrl;
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = (err) => reject(err);
  });

  const pdf = new jsPDF({
    orientation,
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 8;
  const usableWidthMm = pageWidth - margin * 2;
  const usableHeightMm = pageHeight - margin * 2;

  const pxPerMm = img.width / usableWidthMm;
  const pageSliceHeightPx = Math.floor(usableHeightMm * pxPerMm);

  let yOffsetPx = 0;
  let pageIndex = 0;

  while (yOffsetPx < img.height) {
    const sliceHeightPx = Math.min(pageSliceHeightPx, img.height - yOffsetPx);
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = sliceHeightPx;

    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(
        img,
        0,
        yOffsetPx,
        img.width,
        sliceHeightPx,
        0,
        0,
        img.width,
        sliceHeightPx
      );
    }

    const sliceDataUrl = canvas.toDataURL('image/png');
    const sliceHeightMm = sliceHeightPx / pxPerMm;

    if (pageIndex > 0) {
      pdf.addPage();
    }

    pdf.addImage(sliceDataUrl, 'PNG', margin, margin, usableWidthMm, sliceHeightMm, undefined, 'FAST');
    yOffsetPx += sliceHeightPx;
    pageIndex += 1;
  }

  const outName = fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`;
  const pdfBytes = new Uint8Array(pdf.output('arraybuffer'));
  await saveOrShareFile({
    fileName: outName,
    data: pdfBytes,
    mimeType: 'application/pdf',
  });
}

/**
 * Exports an array of elements (e.g., Monthly Payment Slips—one per customer)
 * so each slip starts cleanly on an A4 page without awkward splits.
 */
export async function exportSlipElementsToPdf(elements: HTMLElement[], fileName: string): Promise<void> {
  if (elements.length === 0) return;

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 10;
  const usableWidth = pageWidth - margin * 2;
  const usableHeight = pageHeight - margin * 2;

  for (let i = 0; i < elements.length; i++) {
    const el = elements[i];
    const dataUrl = await toPng(el, {
      backgroundColor: '#ffffff',
      pixelRatio: 2,
      cacheBust: true,
    });

    const img = new Image();
    img.src = dataUrl;
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = (err) => reject(err);
    });

    let renderWidth = usableWidth;
    let renderHeight = (img.height * renderWidth) / img.width;

    if (renderHeight > usableHeight) {
      const ratio = usableHeight / renderHeight;
      renderHeight = usableHeight;
      renderWidth = renderWidth * ratio;
    }

    if (i > 0) {
      pdf.addPage();
    }

    const offsetX = margin + (usableWidth - renderWidth) / 2;
    pdf.addImage(dataUrl, 'PNG', offsetX, margin, renderWidth, renderHeight, undefined, 'FAST');
  }

  const outName = fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`;
  const pdfBytes = new Uint8Array(pdf.output('arraybuffer'));
  await saveOrShareFile({
    fileName: outName,
    data: pdfBytes,
    mimeType: 'application/pdf',
  });
}

export interface CustomerBillPdfParts {
  headerEl: HTMLElement;
  tableEl: HTMLElement;
  footerEl: HTMLElement;
  dairyName?: string;
  customerLabel?: string;
  reportTitle?: string;
}

function enforcePdfGridColumns(root: HTMLElement): void {
  root.querySelectorAll<HTMLElement>('.print-meta-grid-4').forEach((el) => {
    el.style.display = 'grid';
    el.style.gridTemplateColumns = 'repeat(4, minmax(0, 1fr))';
  });
  root.querySelectorAll<HTMLElement>('.print-summary-grid-7').forEach((el) => {
    el.style.display = 'grid';
    el.style.gridTemplateColumns = 'repeat(7, minmax(0, 1fr))';
  });
  root.querySelectorAll<HTMLElement>('.print-summary-grid-6').forEach((el) => {
    el.style.display = 'grid';
    el.style.gridTemplateColumns = 'repeat(6, minmax(0, 1fr))';
  });
}

/**
 * Composes exact A4 Landscape pages for Customer Milk Purchase Bill:
 * - Repeats table <thead> on every new page
 * - Preserves identical column widths across all pages
 * - Never splits a table <tr> row across pages
 * - Renders <tfoot> + Payment Summary + Signatures ONCE at the end, never duplicated or cut off
 */
export async function exportCustomerBillLandscapePdf(
  parts: CustomerBillPdfParts,
  fileName: string
): Promise<void> {
  const A4_WIDTH_MM = 297;
  const A4_HEIGHT_MM = 210;
  const MARGIN_MM = 8;
  const USABLE_WIDTH_MM = A4_WIDTH_MM - MARGIN_MM * 2; // 281mm
  const USABLE_HEIGHT_MM = A4_HEIGHT_MM - MARGIN_MM * 2; // 194mm

  const PAGE_WIDTH_PX = 1080;
  const MAX_PAGE_HEIGHT_PX = Math.floor((USABLE_HEIGHT_MM / USABLE_WIDTH_MM) * PAGE_WIDTH_PX) - 12;

  const stage = document.createElement('div');
  stage.style.position = 'fixed';
  stage.style.left = '-99999px';
  stage.style.top = '0';
  stage.style.width = `${PAGE_WIDTH_PX}px`;
  stage.style.background = '#ffffff';
  stage.style.zIndex = '-1';
  stage.style.pointerEvents = 'none';
  document.body.appendChild(stage);

  try {
    // 1. Measure Header, Thead, Column Widths, Rows, Tfoot, and Footer heights at PAGE_WIDTH_PX
    const measureWrap = document.createElement('div');
    measureWrap.style.width = `${PAGE_WIDTH_PX}px`;
    measureWrap.style.background = '#ffffff';
    measureWrap.style.padding = '12px';
    measureWrap.style.boxSizing = 'border-box';
    measureWrap.style.display = 'flex';
    measureWrap.style.flexDirection = 'column';
    measureWrap.style.gap = '10px';
    stage.appendChild(measureWrap);

    const headerClone = parts.headerEl.cloneNode(true) as HTMLElement;
    headerClone.style.overflow = 'visible';
    enforcePdfGridColumns(headerClone);
    measureWrap.appendChild(headerClone);

    const tableCloneForMeasure = parts.tableEl.cloneNode(true) as HTMLTableElement;
    tableCloneForMeasure.style.width = '100%';
    tableCloneForMeasure.style.tableLayout = 'auto';
    measureWrap.appendChild(tableCloneForMeasure);

    const footerClone = parts.footerEl.cloneNode(true) as HTMLElement;
    footerClone.style.overflow = 'visible';
    enforcePdfGridColumns(footerClone);
    measureWrap.appendChild(footerClone);

    const headerHeight = headerClone.getBoundingClientRect().height;
    const theadEl = tableCloneForMeasure.querySelector('thead');
    const tbodyEl = tableCloneForMeasure.querySelector('tbody');
    const tfootEl = tableCloneForMeasure.querySelector('tfoot');

    const theadHeight = theadEl ? theadEl.getBoundingClientRect().height : 0;
    const colWidthsPx = theadEl
      ? Array.from(theadEl.querySelectorAll('th')).map((th) => th.getBoundingClientRect().width)
      : [];
    const totalMeasuredTableW = colWidthsPx.reduce((s, w) => s + w, 0);
    const colWidthPcts =
      totalMeasuredTableW > 0
        ? colWidthsPx.map((w) => `${((w / totalMeasuredTableW) * 100).toFixed(3)}%`)
        : [];

    const rowNodes = tbodyEl ? Array.from(tbodyEl.querySelectorAll('tr')) : [];
    const rowHeights = rowNodes.map((tr) => tr.getBoundingClientRect().height);
    const tfootHeight = tfootEl ? tfootEl.getBoundingClientRect().height : 0;
    const footerHeight = footerClone.getBoundingClientRect().height;

    measureWrap.remove();

    // 2. Paginate rows cleanly into discrete page specifications
    interface PagePlan {
      includeHeader: boolean;
      rowIndices: number[];
      includeTfoot: boolean;
      includeFooter: boolean;
    }

    const pages: PagePlan[] = [];
    const PAGE_BORDER_AND_PADDING_PX = 28;
    const GAP_PX = 10;
    const CONT_BAR_HEIGHT_PX = 26;

    let currentPlan: PagePlan = {
      includeHeader: true,
      rowIndices: [],
      includeTfoot: false,
      includeFooter: false,
    };
    let usedHeight = PAGE_BORDER_AND_PADDING_PX + headerHeight + GAP_PX + theadHeight + 4;

    for (let i = 0; i < rowNodes.length; i++) {
      const rH = rowHeights[i];
      if (usedHeight + rH > MAX_PAGE_HEIGHT_PX && currentPlan.rowIndices.length > 0) {
        pages.push(currentPlan);
        currentPlan = {
          includeHeader: false,
          rowIndices: [i],
          includeTfoot: false,
          includeFooter: false,
        };
        usedHeight = PAGE_BORDER_AND_PADDING_PX + CONT_BAR_HEIGHT_PX + GAP_PX + theadHeight + rH + 4;
      } else {
        currentPlan.rowIndices.push(i);
        usedHeight += rH;
      }
    }

    // Place tfoot + footer (Payment Summary + Signatures) ONCE at the end without splitting or duplicating
    const trailingNeeded = tfootHeight + GAP_PX + footerHeight;
    if (usedHeight + trailingNeeded <= MAX_PAGE_HEIGHT_PX) {
      currentPlan.includeTfoot = true;
      currentPlan.includeFooter = true;
      pages.push(currentPlan);
    } else if (usedHeight + tfootHeight <= MAX_PAGE_HEIGHT_PX && currentPlan.rowIndices.length > 0) {
      currentPlan.includeTfoot = true;
      pages.push(currentPlan);
      pages.push({
        includeHeader: false,
        rowIndices: [],
        includeTfoot: false,
        includeFooter: true,
      });
    } else {
      if (currentPlan.rowIndices.length > 0 || currentPlan.includeHeader) {
        pages.push(currentPlan);
      }
      pages.push({
        includeHeader: false,
        rowIndices: [],
        includeTfoot: true,
        includeFooter: true,
      });
    }

    // 3. Render each discrete page to PNG and assemble A4 Landscape PDF
    const pdf = new jsPDF({
      orientation: 'landscape',
      unit: 'mm',
      format: 'a4',
    });

    const origHeader = parts.headerEl;
    const origThead = parts.tableEl.querySelector('thead');
    const origRows = Array.from(parts.tableEl.querySelectorAll('tbody > tr'));
    const origTfoot = parts.tableEl.querySelector('tfoot');
    const origFooter = parts.footerEl;

    const dairyTitle = parts.dairyName?.trim() || 'Brahmani Milk Dairy, Gundau';
    const custSuffix = parts.customerLabel?.trim() ? ` (${parts.customerLabel.trim()})` : '';

    for (let pIdx = 0; pIdx < pages.length; pIdx++) {
      const plan = pages[pIdx];

      const pageEl = document.createElement('div');
      pageEl.style.width = `${PAGE_WIDTH_PX}px`;
      pageEl.style.background = '#ffffff';
      pageEl.style.padding = '12px';
      pageEl.style.boxSizing = 'border-box';
      pageEl.style.display = 'flex';
      pageEl.style.flexDirection = 'column';
      pageEl.style.gap = `${GAP_PX}px`;
      pageEl.style.border = '1px solid #B8D4CB';
      pageEl.style.borderRadius = '8px';

      if (plan.includeHeader) {
        const hdr = origHeader.cloneNode(true) as HTMLElement;
        enforcePdfGridColumns(hdr);
        pageEl.appendChild(hdr);
      } else {
        const contBar = document.createElement('div');
        contBar.style.display = 'flex';
        contBar.style.justifyContent = 'space-between';
        contBar.style.alignItems = 'center';
        contBar.style.paddingBottom = '6px';
        contBar.style.borderBottom = '1px solid #0f766e';
        contBar.style.fontSize = '11px';
        contBar.style.color = '#134e4a';
        contBar.style.fontWeight = '600';

        const leftSpan = document.createElement('span');
        const reportLabel = parts.reportTitle?.trim() || 'Customer Milk Purchase Bill';
        leftSpan.textContent = `${dairyTitle} — ${reportLabel}${custSuffix} (Continued)`;
        const rightSpan = document.createElement('span');
        rightSpan.textContent = `Page ${pIdx + 1} of ${pages.length}`;
        contBar.appendChild(leftSpan);
        contBar.appendChild(rightSpan);
        pageEl.appendChild(contBar);
      }

      if (plan.rowIndices.length > 0 || plan.includeTfoot) {
        const tbl = document.createElement('table');
        tbl.className = parts.tableEl.className;
        tbl.style.width = '100%';
        tbl.style.borderCollapse = 'collapse';
        if (colWidthPcts.length > 0) {
          tbl.style.tableLayout = 'fixed';
          const cg = document.createElement('colgroup');
          for (const pct of colWidthPcts) {
            const col = document.createElement('col');
            col.style.width = pct;
            cg.appendChild(col);
          }
          tbl.appendChild(cg);
        }

        if (origThead) {
          tbl.appendChild(origThead.cloneNode(true));
        }

        if (plan.rowIndices.length > 0) {
          const tb = document.createElement('tbody');
          for (const rowIdx of plan.rowIndices) {
            if (origRows[rowIdx]) {
              tb.appendChild(origRows[rowIdx].cloneNode(true));
            }
          }
          tbl.appendChild(tb);
        }

        if (plan.includeTfoot && origTfoot) {
          tbl.appendChild(origTfoot.cloneNode(true));
        }

        pageEl.appendChild(tbl);
      }

      if (plan.includeFooter) {
        const ftr = origFooter.cloneNode(true) as HTMLElement;
        enforcePdfGridColumns(ftr);
        pageEl.appendChild(ftr);
      }

      stage.appendChild(pageEl);

      const dataUrl = await toPng(pageEl, {
        backgroundColor: '#ffffff',
        pixelRatio: 2,
        cacheBust: true,
      });

      const img = new Image();
      img.src = dataUrl;
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = (err) => reject(err);
      });

      let renderW = USABLE_WIDTH_MM;
      let renderH = (img.height * renderW) / img.width;
      if (renderH > USABLE_HEIGHT_MM) {
        const ratio = USABLE_HEIGHT_MM / renderH;
        renderH = USABLE_HEIGHT_MM;
        renderW = renderW * ratio;
      }

      if (pIdx > 0) {
        pdf.addPage();
      }

      const offsetX = MARGIN_MM + (USABLE_WIDTH_MM - renderW) / 2;
      pdf.addImage(dataUrl, 'PNG', offsetX, MARGIN_MM, renderW, renderH, undefined, 'FAST');

      pageEl.remove();
    }

    const outName = fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`;
    const pdfBytes = new Uint8Array(pdf.output('arraybuffer'));
    await saveOrShareFile({
      fileName: outName,
      data: pdfBytes,
      mimeType: 'application/pdf',
    });
  } finally {
    stage.remove();
  }
}
