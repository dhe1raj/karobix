import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Info, Printer, X } from "lucide-react";
import { errorMessage, get } from "../lib/api";
import { buildKotLines, buildReceiptLines, thermalText, type KotTicket, type PaperWidth, type ReceiptInvoice } from "../lib/thermal";
import { Button, SegmentedPills } from "./ui";

interface Props {
  open: boolean;
  onClose: () => void;
  kind: "receipt" | "kot";
  invoice?: ReceiptInvoice | null;
  ticket?: KotTicket | null;
  tickets?: KotTicket[];
  restaurantName?: string;
  branchName?: string;
  initialWidth?: PaperWidth;
  title?: string;
  /** Optional audit hook called when the operator starts a print. Never blocks printing. */
  onPrint?: (width: PaperWidth, ticketId?: string) => Promise<any> | any;
}

/**
 * Thermal print preview and browser-print fallback for 58mm and 80mm rolls.
 * Browser printing is the supported output path here. Raw ESC/POS transport over USB, Bluetooth or
 * LAN needs a local print bridge and is not included; physical printer output is not claimed.
 */
export default function ThermalPrintModal({ open, onClose, kind, invoice, ticket, tickets, restaurantName, branchName, initialWidth, title, onPrint }: Props) {
  const [width, setWidth] = useState<PaperWidth>(initialWidth ?? 80);
  const [connection, setConnection] = useState<string>("BROWSER");
  const [prefError, setPrefError] = useState<string | null>(null);
  const [ticketIndex, setTicketIndex] = useState(0);
  const [printError, setPrintError] = useState<string | null>(null);
  const [printLog, setPrintLog] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTicketIndex(0);
    setPrintError(null);
    setPrefError(null);
    setPrintLog(null);
    if (initialWidth) setWidth(initialWidth);
    let alive = true;
    get("/api/pos/preferences")
      .then((res) => {
        if (!alive) return;
        const p = res.preferences?.printer;
        if (p) {
          if (!initialWidth && (p.width === 58 || p.width === 80)) setWidth(p.width);
          if (typeof p.connection === "string") setConnection(p.connection);
        }
      })
      .catch((e) => { if (alive) setPrefError(errorMessage(e)); });
    return () => { alive = false; };
  }, [open, initialWidth]);

  const allTickets = tickets && tickets.length ? tickets : ticket ? [ticket] : [];
  const activeTicket = allTickets[Math.min(ticketIndex, Math.max(0, allTickets.length - 1))];
  const lines = useMemo(() => {
    if (kind === "receipt" && invoice) return buildReceiptLines(invoice, width);
    if (kind === "kot" && activeTicket) return buildKotLines(activeTicket, width, { restaurantName, branchName });
    return ["Nothing to print."];
  }, [kind, invoice, activeTicket, width, restaurantName, branchName]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.body.classList.contains("thermal-print-active")) onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const printNow = () => {
    setPrintError(null);
    setPrintLog(null);
    if (onPrint) {
      Promise.resolve()
        .then(() => onPrint(width, activeTicket?.id))
        .then((res) => setPrintLog(res?.reprint ? `Print logged as reprint (copy #${res.printCount}).` : "Print logged in the activity trail."))
        .catch(() => setPrintLog("Print log could not be saved. The print preview still works and the saved bill is unchanged."));
    }
    document.body.classList.add("thermal-print-active");
    const cleanup = () => {
      document.body.classList.remove("thermal-print-active");
      window.removeEventListener("afterprint", cleanup);
    };
    window.addEventListener("afterprint", cleanup);
    try {
      window.setTimeout(() => {
        try { window.print(); } catch (e) { cleanup(); setPrintError("The browser could not open the print dialog. Use the preview text and try again."); }
      }, 60);
    } catch (e) {
      cleanup();
      setPrintError("The browser could not open the print dialog. Use the preview text and try again.");
    }
  };

  const cols = width === 58 ? 32 : 42;
  const titleText = title ?? (kind === "receipt" ? `Thermal receipt · ${width}mm` : `Kitchen order ticket · ${width}mm`);
  // Page height follows the receipt text so "Save as PDF" and roll printers do not get a blank A4 sheet.
  // Matches the print CSS line heights below (58mm: 9.4px * 1.3; 80mm: 10.7px * 1.32), 4mm vertical padding, 3mm safety.
  const lineHeightMm = (width === 58 ? 9.4 * 1.3 : 10.7 * 1.32) * 25.4 / 96;
  const pageHeightMm = Math.max(40, Math.ceil(lines.length * lineHeightMm + 4 + 3));

  // Portal to <body> so print media can hide #root and print only the thermal paper,
  // without the app layout adding blank pages behind the receipt.
  return createPortal(
    <div className="thermal-print-modal fixed inset-0 z-[70] flex items-end justify-center bg-ink-950/50 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={titleText}>
      <style>{`@media print { @page { size: ${width}mm ${pageHeightMm}mm; margin: 0; } }`}</style>
      <div className="flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-t-[14px] border border-line bg-canvas shadow-2xl sm:rounded-[14px]">
        <div className="thermal-print-chrome flex items-start justify-between gap-3 border-b border-line bg-white px-4 py-3">
          <div>
            <p className="text-[11px] font-semibold text-muted">{kind === "receipt" ? "Customer bill" : "Kitchen ticket"}</p>
            <h2 className="mt-0.5 text-base font-bold text-ink-900">{titleText}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close print preview" className="flex h-11 w-11 items-center justify-center rounded-lg border border-line text-ink-700 hover:bg-brand-50">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="thermal-print-chrome flex flex-wrap items-center gap-3 border-b border-line bg-white/70 px-4 py-3">
          <SegmentedPills
            options={[{ id: "58", label: "58mm" }, { id: "80", label: "80mm" }]}
            value={String(width)}
            onChange={(v) => setWidth(v === "58" ? 58 : 80)}
          />
          <span className="text-xs text-muted">Preview grid: {cols} characters per line. The print dialog uses the selected paper width with zero page margin.</span>
          {allTickets.length > 1 && kind === "kot" && (
            <label className="ml-auto flex items-center gap-2 text-xs font-medium text-ink-700">
              Ticket
              <select value={ticketIndex} onChange={(e) => setTicketIndex(Number(e.target.value))} className="h-9 rounded-lg border border-line-strong bg-white px-2 text-xs font-semibold">
                {allTickets.map((t, i) => (
                  <option key={i} value={i}>KOT #{t.kot_no ?? i + 1}{t.station_name ? ` · ${t.station_name}` : ""}</option>
                ))}
              </select>
            </label>
          )}
        </div>

        <div className="thermal-print-scroll min-h-0 flex-1 overflow-y-auto bg-[#dfe5df] px-3 py-5 sm:px-6">
          <div
            className="thermal-print-target thermal-paper"
            data-width={String(width)}
            style={{ width: width === 58 ? "58mm" : "80mm", ["--thermal-width" as any]: width === 58 ? "58mm" : "80mm" }}
            aria-label={`${width}mm print preview`}
          >
            {thermalText(lines)}
          </div>
        </div>

        <div className="thermal-print-chrome space-y-2 border-t border-line bg-white px-4 py-3">
          {(printError || prefError) && <p className="text-xs font-medium text-red-700">{printError ?? prefError}</p>}
          {printLog && <p className="text-xs font-medium text-ink-700">{printLog}</p>}
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={printNow} icon={<Printer className="h-4 w-4" />}>Print {width}mm</Button>
            <Button variant="secondary" onClick={() => navigator.clipboard?.writeText(thermalText(lines)).catch(() => {})}>Copy preview text</Button>
            <Button variant="ghost" onClick={onClose}>Close</Button>
            <span className="ml-auto text-[11px] text-muted">{connection === "BROWSER" ? "Browser print / Save as PDF" : `${connection} setup requested; browser print now`}</span>
          </div>
          <p className="flex items-start gap-1.5 text-[11px] leading-snug text-muted">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              Browser print is the verified fallback for any OS-installed printer. Direct silent ESC/POS printing over USB, Bluetooth or Wi-Fi needs a local print bridge (not included). Physical printer output is not verified in this release.
              {connection !== "BROWSER" ? ` Requested connection: ${connection}. Connect it through the OS driver or a local bridge.` : ""}
            </span>
          </p>
        </div>
      </div>
    </div>,
    document.body,
  );
}
