import { bpsOf } from "./util";

export interface LineTaxResult {
  /** Pre-tax taxable amount in paise. */
  taxablePaise: number;
  /** Total GST in paise. */
  taxPaise: number;
  /** CGST component in paise (50% of intra-state GST). */
  cgstPaise: number;
  /** SGST component in paise (remainder of intra-state GST). */
  sgstPaise: number;
  /** IGST component in paise (for inter-state supply). */
  igstPaise: number;
  /** Gross total (taxable + tax) in paise. */
  grossPaise: number;
}

/**
 * Split total GST into CGST/SGST (intra-state) or IGST (inter-state).
 * Indian restaurant dine-in/takeaway is intra-state by default.
 */
export function splitGst(taxPaise: number, isInterState = false): { cgstPaise: number; sgstPaise: number; igstPaise: number } {
  if (taxPaise <= 0) return { cgstPaise: 0, sgstPaise: 0, igstPaise: 0 };
  if (isInterState) return { cgstPaise: 0, sgstPaise: 0, igstPaise: taxPaise };
  const cgstPaise = Math.floor(taxPaise / 2);
  const sgstPaise = taxPaise - cgstPaise;
  return { cgstPaise, sgstPaise, igstPaise: 0 };
}

/**
 * Compute taxable value, GST and GST component split for a line amount.
 * - When taxInclusive=false (default): `amountPaise` is taxable value; tax is added on top.
 * - When taxInclusive=true: `amountPaise` already includes GST; taxable is backed out cleanly
 *   so `taxablePaise + taxPaise === amountPaise` with zero 1-paise rounding drift.
 */
export function computeLineTax(
  amountPaise: number,
  rateBps: number,
  taxInclusive: boolean,
  isInterState = false,
): LineTaxResult {
  const cleanAmount = Math.max(0, Math.round(amountPaise));
  const cleanRate = Math.max(0, Math.round(rateBps));

  let taxablePaise: number;
  let taxPaise: number;

  if (cleanRate === 0 || cleanAmount === 0) {
    taxablePaise = cleanAmount;
    taxPaise = 0;
  } else if (taxInclusive) {
    taxablePaise = Math.round((cleanAmount * 10000) / (10000 + cleanRate));
    taxPaise = cleanAmount - taxablePaise;
  } else {
    taxablePaise = cleanAmount;
    taxPaise = bpsOf(taxablePaise, cleanRate);
  }

  const split = splitGst(taxPaise, isInterState);
  return {
    taxablePaise,
    taxPaise,
    ...split,
    grossPaise: taxablePaise + taxPaise,
  };
}
