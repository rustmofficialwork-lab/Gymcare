import { ChevronLeft, ChevronRight, Copy, Printer, QrCode, ShieldCheck } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { formatCurrency, prettyDate, type PaymentRecord } from "@/lib/gymcare";
import { toast } from "sonner";

export function PaginationBar({
  page,
  totalPages,
  total,
  onPage,
}: {
  page: number;
  totalPages: number;
  total: number;
  onPage: (next: number) => void;
}) {
  if (totalPages <= 1) return null;
  return (
    <div className="pagination-bar" role="navigation" aria-label="Pagination">
      <span className="muted text-sm">
        Page {page} of {totalPages} ({total} records)
      </span>
      <div className="pagination-actions">
        <button
          type="button"
          className="subtle-button"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
        >
          <ChevronLeft size={14} /> Prev
        </button>
        <button
          type="button"
          className="subtle-button"
          disabled={page >= totalPages}
          onClick={() => onPage(page + 1)}
        >
          Next <ChevronRight size={14} />
        </button>
      </div>
    </div>
  );
}

function hashBit(token: string, r: number, c: number): boolean {
  let h = (r * 31 + c * 17 + 7) | 0;
  for (let i = 0; i < token.length; i++) {
    h = (Math.imul(h ^ token.charCodeAt(i), 2654435761) >>> 0) % 997;
  }
  return h % 2 === 0;
}

export function MemberQrCard({ memberName, token }: { memberName: string; token: string }) {
  const size = 15;
  const cells: Array<{ r: number; c: number }> = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const inFinder = (r < 4 && c < 4) || (r < 4 && c >= size - 4) || (r >= size - 4 && c < 4);
      const isBorder =
        inFinder &&
        (r === 0 ||
          r === 3 ||
          r === size - 1 ||
          r === size - 4 ||
          c === 0 ||
          c === 3 ||
          c === size - 1 ||
          c === size - 4);
      const isCenter =
        (r >= 1 && r <= 2 && c >= 1 && c <= 2) ||
        (r >= 1 && r <= 2 && c >= size - 3 && c <= size - 2) ||
        (r >= size - 3 && r <= size - 2 && c >= 1 && c <= 2);
      if (isBorder || isCenter || (!inFinder && hashBit(token, r, c))) {
        cells.push({ r, c });
      }
    }
  }

  return (
    <div className="qr-card">
      <svg
        width="108"
        height="108"
        viewBox={`0 0 ${size} ${size}`}
        role="img"
        aria-label={`QR identifier for ${memberName}`}
        className="qr-svg"
      >
        <rect width={size} height={size} fill="#f8fafc" rx="1" />
        {cells.map((cell) => (
          <rect
            key={`${cell.r}-${cell.c}`}
            x={cell.c}
            y={cell.r}
            width="0.92"
            height="0.92"
            fill="#0f172a"
          />
        ))}
      </svg>
      <div className="qr-meta">
        <strong>
          <QrCode size={14} /> {memberName}
        </strong>
        <code>{token}</code>
        <button
          type="button"
          className="subtle-button"
          onClick={() => {
            navigator.clipboard?.writeText(token);
            toast.success("QR token copied.");
          }}
        >
          <Copy size={13} /> Copy token
        </button>
      </div>
    </div>
  );
}

export function PaymentReceiptDialog({
  gymName,
  payment,
  onClose,
}: {
  gymName: string;
  payment: PaymentRecord | null;
  onClose: () => void;
}) {
  return (
    <Dialog open={Boolean(payment)} onOpenChange={() => onClose()}>
      <DialogContent className="receipt-dialog">
        <DialogTitle>Payment receipt</DialogTitle>
        <DialogDescription>
          Official record for {gymName}. Print or save as PDF from your browser.
        </DialogDescription>
        {payment && (
          <div className="receipt-body">
            <div className="receipt-header">
              <strong>{gymName}</strong>
              <code>{payment.receiptNumber}</code>
            </div>
            <dl className="detail-grid">
              <dt>Member</dt>
              <dd>{payment.memberName ?? payment.member_id}</dd>
              <dt>Amount paid</dt>
              <dd className="tabular">{formatCurrency(payment.amount, payment.currency)}</dd>
              <dt>Balance due</dt>
              <dd className="tabular">{formatCurrency(payment.amountDue, payment.currency)}</dd>
              <dt>Method</dt>
              <dd>{payment.method.replace("_", " ")}</dd>
              <dt>Status</dt>
              <dd>{payment.status}</dd>
              <dt>Recorded</dt>
              <dd>{prettyDate(payment.createdAt)}</dd>
              {payment.notes && (
                <>
                  <dt>Notes</dt>
                  <dd>{payment.notes}</dd>
                </>
              )}
            </dl>
            <div className="notice">
              <ShieldCheck size={16} />
              <p>Idempotency key: {payment.idempotencyKey}. No online card gateway charged.</p>
            </div>
            <div className="modal-actions no-print">
              <button type="button" className="secondary-button" onClick={onClose}>
                Close
              </button>
              <button type="button" className="primary-button" onClick={() => window.print()}>
                <Printer size={15} /> Print receipt
              </button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
