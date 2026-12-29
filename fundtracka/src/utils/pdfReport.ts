import { jsPDF } from 'jspdf';
import type { ExpenseRecord, Organization, Transaction } from '../types/fundtracka';
import { formatKes } from './fees';

async function loadLogoAsPngDataUrl(src: string): Promise<string | null> {
  try {
    const img = await new Promise<HTMLImageElement | null>((resolve) => {
      const el = new Image();
      if (!src.startsWith('/') && !src.startsWith('data:')) {
        el.crossOrigin = 'anonymous';
      }
      const timer = window.setTimeout(() => resolve(null), 3500);
      el.onload = () => {
        window.clearTimeout(timer);
        resolve(el);
      };
      el.onerror = () => {
        window.clearTimeout(timer);
        resolve(null);
      };
      el.src = src;
    });
    if (!img || !img.naturalWidth || !img.naturalHeight) return null;
    const size = 240;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, size, size);
    const scale = Math.min((size - 24) / img.naturalWidth, (size - 24) / img.naturalHeight);
    const drawW = img.naturalWidth * scale;
    const drawH = img.naturalHeight * scale;
    ctx.drawImage(img, (size - drawW) / 2, (size - drawH) / 2, drawW, drawH);
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

function truncateText(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, Math.max(0, maxLen - 1))}…`;
}

export async function downloadFundReportPdf(params: {
  org: Organization;
  transactions: Transaction[];
  expenses: ExpenseRecord[];
  totalRaised: number;
  totalExpenses: number;
  netBalance: number;
  totalWalletFees: number;
  filterLabel?: string;
}): Promise<void> {
  const {
    org,
    transactions,
    expenses,
    totalRaised,
    totalExpenses,
    netBalance,
    totalWalletFees,
    filterLabel,
  } = params;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentW = pageW - margin * 2;

  // Header Banner
  doc.setFillColor(11, 16, 38); // #0B1026
  doc.rect(0, 0, pageW, 38, 'F');
  doc.setFillColor(13, 148, 136); // #0D9488 accent bar
  doc.rect(0, 38, pageW, 1.5, 'F');

  let textStartX = margin;
  if (org.logoUrl) {
    const logoPng = await loadLogoAsPngDataUrl(org.logoUrl);
    if (logoPng) {
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(margin, 7, 24, 24, 3, 3, 'F');
      doc.addImage(logoPng, 'PNG', margin + 1, 8, 22, 22);
      textStartX = margin + 29;
    }
  }

  doc.setTextColor(45, 212, 191);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('FUNDTRACKA · ACCOUNTABILITY & RECONCILIATION REPORT', textStartX, 13.5);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(17);
  doc.text(truncateText(org.name, 42), textStartX, 22);

  doc.setTextColor(203, 213, 225);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  const destLine = org.destination.shortCode.trim()
    ? `${org.destination.type.toUpperCase()} ${org.destination.shortCode}${org.destination.accountNumber ? ` · Acc: ${org.destination.accountNumber}` : ''}`
    : 'Setup preview (payout number pending)';
  doc.text(`${destLine}  ·  ${org.location || 'Kenya'}`, textStartX, 29);

  const generatedStr = new Date().toLocaleString('en-KE', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  doc.setFontSize(7.5);
  doc.text(`Generated: ${generatedStr}`, pageW - margin, 29, { align: 'right' });

  let y = 47;
  if (filterLabel) {
    doc.setTextColor(71, 85, 105);
    doc.setFontSize(8.5);
    doc.text(`Filter: ${filterLabel}`, margin, y);
    y += 5;
  }

  // 4 Summary KPI Boxes
  const kpiGap = 3.5;
  const kpiW = (contentW - kpiGap * 3) / 4;
  const kpis = [
    { label: 'TOTAL COLLECTED', value: formatKes(totalRaised), color: [13, 148, 136] as const },
    { label: 'LOGGED EXPENSES', value: formatKes(totalExpenses), color: [217, 119, 6] as const },
    {
      label: 'NET REMAINING',
      value: formatKes(netBalance),
      color: netBalance >= 0 ? ([11, 16, 38] as const) : ([220, 38, 38] as const),
    },
    { label: 'SERVICE FEES', value: formatKes(totalWalletFees, true), color: [37, 99, 235] as const },
  ];

  kpis.forEach((k, idx) => {
    const x = margin + idx * (kpiW + kpiGap);
    doc.setFillColor(247, 248, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, y, kpiW, 18, 2, 2, 'FD');
    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.text(k.label, x + 3, y + 6);
    doc.setTextColor(k.color[0], k.color[1], k.color[2]);
    doc.setFontSize(10.5);
    doc.text(truncateText(k.value, 16), x + 3, y + 13.5);
  });

  y += 26;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageH - 18) {
      doc.addPage();
      y = 16;
    }
  };

  // Transactions Section
  doc.setTextColor(11, 16, 38);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`Payments Ledger (${transactions.length})`, margin, y);
  y += 4;

  const drawTxHeader = () => {
    doc.setFillColor(241, 245, 249);
    doc.rect(margin, y, contentW, 7, 'F');
    doc.setTextColor(71, 85, 105);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.text('DATE', margin + 2, y + 4.7);
    doc.text('PAYER', margin + 24, y + 4.7);
    doc.text('ITEM / REF NOTE', margin + 67, y + 4.7);
    doc.text('RECEIPT', margin + 114, y + 4.7);
    doc.text('STATUS', margin + 143, y + 4.7);
    doc.text('AMOUNT', pageW - margin - 2, y + 4.7, { align: 'right' });
    y += 7;
  };

  drawTxHeader();

  if (transactions.length === 0) {
    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.text('No payment records match this report filter.', margin + 2, y + 6);
    y += 10;
  } else {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    transactions.forEach((tx, idx) => {
      if (y + 7 > pageH - 18) {
        doc.addPage();
        y = 16;
        drawTxHeader();
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
      }
      if (idx % 2 === 1) {
        doc.setFillColor(250, 251, 253);
        doc.rect(margin, y, contentW, 6.6, 'F');
      }
      const dateStr = new Date(tx.verifiedAtMs || tx.createdAtMs).toLocaleDateString('en-KE', {
        month: 'short',
        day: 'numeric',
        year: '2-digit',
      });
      const payerLabel = truncateText(
        `${tx.payerName || 'Payer'}${tx.unitRef ? ` (${tx.unitRef})` : ''}`,
        24
      );
      const itemLabel = truncateText(tx.campaignTitle || 'Payment', 26);
      const receiptLabel = truncateText(tx.mpesaReceipt || tx.reference || '-', 16);

      doc.setTextColor(71, 85, 105);
      doc.text(dateStr, margin + 2, y + 4.5);
      doc.setTextColor(11, 16, 38);
      doc.text(payerLabel, margin + 24, y + 4.5);
      doc.setTextColor(71, 85, 105);
      doc.text(itemLabel, margin + 67, y + 4.5);
      doc.text(receiptLabel, margin + 114, y + 4.5);
      doc.setTextColor(tx.status === 'paid' ? 13 : 100, tx.status === 'paid' ? 148 : 116, tx.status === 'paid' ? 136 : 139);
      doc.text(tx.status.toUpperCase(), margin + 143, y + 4.5);
      doc.setTextColor(11, 16, 38);
      doc.setFont('helvetica', 'bold');
      doc.text(formatKes(tx.grossAmountKes), pageW - margin - 2, y + 4.5, { align: 'right' });
      doc.setFont('helvetica', 'normal');
      y += 6.6;
    });
  }

  y += 8;
  ensureSpace(24);

  // Expenses Section
  doc.setTextColor(11, 16, 38);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`Recorded Expenses (${expenses.length})`, margin, y);
  y += 4;

  const drawExpHeader = () => {
    doc.setFillColor(241, 245, 249);
    doc.rect(margin, y, contentW, 7, 'F');
    doc.setTextColor(71, 85, 105);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.text('DATE', margin + 2, y + 4.7);
    doc.text('CATEGORY', margin + 24, y + 4.7);
    doc.text('DESCRIPTION', margin + 56, y + 4.7);
    doc.text('VENDOR / REF', margin + 114, y + 4.7);
    doc.text('AMOUNT', pageW - margin - 2, y + 4.7, { align: 'right' });
    y += 7;
  };

  drawExpHeader();

  if (expenses.length === 0) {
    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.text('No expenses recorded yet.', margin + 2, y + 6);
    y += 10;
  } else {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    expenses.forEach((exp, idx) => {
      if (y + 7 > pageH - 18) {
        doc.addPage();
        y = 16;
        drawExpHeader();
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
      }
      if (idx % 2 === 1) {
        doc.setFillColor(250, 251, 253);
        doc.rect(margin, y, contentW, 6.6, 'F');
      }
      const dateStr = new Date(exp.incurredAtMs || exp.createdAtMs).toLocaleDateString('en-KE', {
        month: 'short',
        day: 'numeric',
        year: '2-digit',
      });
      doc.setTextColor(71, 85, 105);
      doc.text(dateStr, margin + 2, y + 4.5);
      doc.text(truncateText(exp.category || 'Expense', 18), margin + 24, y + 4.5);
      doc.setTextColor(11, 16, 38);
      doc.text(truncateText(exp.title, 33), margin + 56, y + 4.5);
      doc.setTextColor(71, 85, 105);
      doc.text(
        truncateText(`${exp.vendorName || ''}${exp.receiptRef ? ` (${exp.receiptRef})` : ''}`, 24),
        margin + 114,
        y + 4.5
      );
      doc.setTextColor(180, 83, 9);
      doc.setFont('helvetica', 'bold');
      doc.text(`-${formatKes(exp.amountKes)}`, pageW - margin - 2, y + 4.5, { align: 'right' });
      doc.setFont('helvetica', 'normal');
      y += 6.6;
    });
  }

  // Footer on every page
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i += 1) {
    doc.setPage(i);
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, pageH - 12, pageW - margin, pageH - 12);
    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.text(
      `Powered by FundTracka · ${org.name} · Official Reconciliation PDF`,
      margin,
      pageH - 7.5
    );
    doc.text(`Page ${i} of ${totalPages}`, pageW - margin, pageH - 7.5, { align: 'right' });
  }

  const safeSlug = org.slug.replace(/[^a-z0-9-_]/gi, '-').toLowerCase() || 'report';
  const dateTag = new Date().toISOString().slice(0, 10);
  doc.save(`fundtracka-${safeSlug}-report-${dateTag}.pdf`);
}
