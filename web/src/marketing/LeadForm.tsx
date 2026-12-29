import { useMemo, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import { CheckCircle2, ChevronDown, Loader2 } from "lucide-react";
import { errorMessage, post } from "../lib/api";
import { CONTACT_EMAIL, CONTACT_PHONE, CONTACT_PHONE_HREF } from "../config";
import { btnPrimary } from "./components";
import { trackConversion } from "./analytics";
import { sanitizePath } from "./analytics-core";

const BUSINESS_TYPES = ["Restaurant", "Café", "Quick-service restaurant", "Cloud kitchen", "Multi-outlet food business", "Other"];
const TIME_SLOTS = ["Morning (10 am - 1 pm)", "Afternoon (1 pm - 5 pm)", "Evening (5 pm - 8 pm)", "Any time"];

function todayLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function newKey(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `web-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

interface Fields {
  name: string;
  businessName: string;
  phone: string;
  email: string;
  businessType: string;
  branchCount: string;
  message: string;
  preferredDate: string;
  preferredTime: string;
}

const EMPTY: Fields = {
  name: "",
  businessName: "",
  phone: "",
  email: "",
  businessType: "",
  branchCount: "1",
  message: "",
  preferredDate: "",
  preferredTime: "",
};

function MkField({
  id,
  label,
  required,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  hint?: ReactNode;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-[13px] font-semibold text-ink-800">
        {label}
        {required && <span className="ml-1 text-brand-800" aria-hidden="true">*</span>}
      </label>
      {hint && <p id={`${id}-hint`} className="mt-1 text-[12px] leading-relaxed text-muted">{hint}</p>}
      <div className="mt-1.5">{children}</div>
      {error && <p id={`${id}-error`} className="mt-1.5 text-[12.5px] font-medium text-red-700" role="alert">{error}</p>}
    </div>
  );
}

export default function LeadForm({ kind, sourcePage }: { kind: "enquiry" | "demo"; sourcePage?: string }) {
  const isDemo = kind === "demo";
  const endpoint = isDemo ? "/api/public/demo-requests" : "/api/public/enquiries";
  const [fields, setFields] = useState<Fields>(EMPTY);
  const [honeypot, setHoneypot] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ reference: string; message: string; duplicate: boolean } | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() => newKey());
  const inFlight = useRef(false);
  const minDate = useMemo(() => todayLocal(), []);

  const set = (key: keyof Fields) => (event: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const value = event.target.value;
    setFields((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setServerError(null);
  };

  const validate = (): Record<string, string> => {
    const next: Record<string, string> = {};
    if (fields.name.trim().length < 2) next.name = "Enter your full name.";
    if (fields.businessName.trim().length < 2) next.businessName = "Enter your restaurant or business name.";
    const digits = fields.phone.replace(/\D/g, "");
    if (!/^[0-9+\-\s()]+$/.test(fields.phone.trim()) || digits.length < 7 || digits.length > 15) {
      next.phone = "Enter a valid phone number with 7 to 15 digits.";
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email.trim())) next.email = "Enter a valid email address.";
    if (!fields.businessType) next.businessType = "Select your business type.";
    const branchCount = Number(fields.branchCount);
    if (!Number.isInteger(branchCount) || branchCount < 1 || branchCount > 500) {
      next.branchCount = "Enter a whole number between 1 and 500.";
    }
    if (!isDemo && fields.message.trim().length < 10) next.message = "Tell us a little about your question (at least 10 characters).";
    if (fields.message.length > 2000) next.message = "Message must be 2000 characters or fewer.";
    if (isDemo && fields.preferredDate) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(fields.preferredDate)) next.preferredDate = "Use a valid date.";
      else if (fields.preferredDate < minDate) next.preferredDate = "Choose today or a later date.";
    }
    return next;
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (inFlight.current) return;
    setServerError(null);
    const nextErrors = validate();
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      const firstKey = Object.keys(nextErrors)[0];
      const el = document.getElementById(`lead-${firstKey}`);
      if (el) el.focus();
      return;
    }
    inFlight.current = true;
    setBusy(true);
    try {
      const payload: Record<string, unknown> = {
        name: fields.name.trim(),
        businessName: fields.businessName.trim(),
        phone: fields.phone.trim(),
        email: fields.email.trim(),
        businessType: fields.businessType,
        branchCount: Number(fields.branchCount),
        message: fields.message.trim() || undefined,
        idempotencyKey,
        sourcePage: sourcePage ?? (isDemo ? "/book-demo" : "/contact"),
        website: honeypot,
      };
      if (isDemo) {
        payload.preferredDate = fields.preferredDate || undefined;
        payload.preferredTime = fields.preferredTime || undefined;
      }
      const res = await post(endpoint, payload);
      setDone({ reference: res.reference, message: res.message, duplicate: !!res.duplicate });
      // One conversion per saved request. A duplicate server response sends nothing.
      if (!res.duplicate) {
        const resolvedSource = sanitizePath(sourcePage ?? (isDemo ? "/book-demo" : "/contact"));
        trackConversion(
          isDemo ? "demo_request" : "contact_form_submit",
          `${isDemo ? "demo" : "contact"}|${idempotencyKey}`,
          { form_type: isDemo ? "demo_request" : "contact_form", source_page: resolvedSource },
        );
      }
    } catch (err) {
      setServerError(errorMessage(err));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const reset = () => {
    setFields(EMPTY);
    setErrors({});
    setServerError(null);
    setHoneypot("");
    setDone(null);
    setIdempotencyKey(newKey());
  };

  const describedBy = (id: string, hint?: string) => [hint ? `lead-${id}-hint` : "", errors[id] ? `lead-${id}-error` : ""].filter(Boolean).join(" ") || undefined;

  if (done) {
    return (
      <div className="rounded-[8px] border border-[color:var(--mk-line-strong)] bg-[var(--mk-paper)] p-6 sm:p-8" role="status" aria-live="polite">
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--mk-copper-deep)] text-white">
          <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
        </span>
        <h2 className="mk-h3 mt-5">{done.duplicate ? "Your request was already saved" : isDemo ? "Demo request received" : "Enquiry received"}</h2>
        <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-ink-700">
          {done.duplicate ? "We already have this request from you. The KAROBIX team will contact you using the details you shared." : done.message}
        </p>
        <div className="mt-5 inline-flex flex-wrap items-center gap-2 rounded-[5px] border border-[color:var(--mk-line)] bg-white px-4 py-3">
          <span className="text-[12px] font-bold text-muted">Reference</span>
          <span className="font-mono text-[15px] font-bold tracking-wide text-ink-900">{done.reference}</span>
        </div>
        <div className="mt-5 border-t border-[color:var(--mk-line)] pt-4 text-[12.5px] leading-relaxed text-ink-600">
          <p>
            This website saves your request in the KAROBIX system. It does not send an automatic email or calendar invitation.
            {isDemo ? " No meeting is booked until the KAROBIX team confirms a date and time with you." : " The team will respond using the phone number or email you shared."}
          </p>
          <button type="button" onClick={reset} className="mt-4 font-semibold text-brand-800 underline underline-offset-4 hover:text-brand-900">
            Send another request
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="relative rounded-[8px] border border-[color:var(--mk-line)] bg-[var(--mk-paper)] p-5 shadow-[0_24px_60px_-38px_rgba(25,23,21,0.28)] sm:p-8">
      <div className="absolute -left-[9999px] top-auto h-px w-px overflow-hidden" aria-hidden="true">
        <label htmlFor="lead-website">Website</label>
        <input
          id="lead-website"
          name="website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={honeypot}
          onChange={(event) => setHoneypot(event.target.value)}
        />
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <MkField id="lead-name" label="Your name" required error={errors.name}>
          <input
            id="lead-name"
            name="name"
            className="mk-input"
            autoComplete="name"
            aria-required="true"
            placeholder="e.g. Ananya Rao"
            value={fields.name}
            onChange={set("name")}
            aria-invalid={!!errors.name}
            aria-describedby={describedBy("name")}
          />
        </MkField>
        <MkField id="lead-businessName" label="Restaurant or business name" required error={errors.businessName}>
          <input
            id="lead-businessName"
            name="businessName"
            className="mk-input"
            autoComplete="organization"
            aria-required="true"
            placeholder="e.g. Anna's Kitchen"
            value={fields.businessName}
            onChange={set("businessName")}
            aria-invalid={!!errors.businessName}
            aria-describedby={describedBy("businessName")}
          />
        </MkField>
        <MkField id="lead-phone" label="Phone number" required error={errors.phone} hint="Include the country code if you are outside India.">
          <input
            id="lead-phone"
            name="phone"
            type="tel"
            inputMode="tel"
            className="mk-input"
            autoComplete="tel"
            aria-required="true"
            placeholder="+91 98xxx xxxxx"
            value={fields.phone}
            onChange={set("phone")}
            aria-invalid={!!errors.phone}
            aria-describedby={describedBy("phone", "hint")}
          />
        </MkField>
        <MkField id="lead-email" label="Work email" required error={errors.email}>
          <input
            id="lead-email"
            name="email"
            type="email"
            inputMode="email"
            className="mk-input"
            autoComplete="email"
            aria-required="true"
            placeholder="owner@restaurant.in"
            value={fields.email}
            onChange={set("email")}
            aria-invalid={!!errors.email}
            aria-describedby={describedBy("email")}
          />
        </MkField>
        <MkField id="lead-businessType" label="Business type" required error={errors.businessType}>
          <div className="relative">
            <select
              id="lead-businessType"
              name="businessType"
              aria-required="true"
              className="mk-input appearance-none pr-10"
              value={fields.businessType}
              onChange={set("businessType")}
              aria-invalid={!!errors.businessType}
              aria-describedby={describedBy("businessType")}
            >
              <option value="">Select one</option>
              {BUSINESS_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          </div>
        </MkField>
        <MkField id="lead-branchCount" label="Number of branches" required error={errors.branchCount}>
          <input
            id="lead-branchCount"
            name="branchCount"
            type="number"
            min={1}
            max={500}
            step={1}
            inputMode="numeric"
            aria-required="true"
            className="mk-input"
            value={fields.branchCount}
            onChange={set("branchCount")}
            aria-invalid={!!errors.branchCount}
            aria-describedby={describedBy("branchCount")}
          />
        </MkField>
      </div>

      {isDemo && (
        <div className="mt-5 grid gap-5 border-t border-[color:var(--mk-line)] pt-5 sm:grid-cols-2">
          <MkField id="lead-preferredDate" label="Preferred date" error={errors.preferredDate} hint="Optional. A request only; the team confirms the slot with you.">
            <input
              id="lead-preferredDate"
              name="preferredDate"
              type="date"
              min={minDate}
              className="mk-input"
              value={fields.preferredDate}
              onChange={set("preferredDate")}
              aria-invalid={!!errors.preferredDate}
              aria-describedby={describedBy("preferredDate", "hint")}
            />
          </MkField>
          <MkField id="lead-preferredTime" label="Preferred time" hint="India Standard Time (IST).">
            <div className="relative">
              <select
                id="lead-preferredTime"
                name="preferredTime"
                className="mk-input appearance-none pr-10"
                value={fields.preferredTime}
                onChange={set("preferredTime")}
                aria-describedby={describedBy("preferredTime", "hint")}
              >
                <option value="">No preference</option>
                {TIME_SLOTS.map((slot) => <option key={slot} value={slot}>{slot}</option>)}
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            </div>
          </MkField>
        </div>
      )}

      <div className="mt-5">
        <MkField
          id="lead-message"
          label={isDemo ? "Anything we should know before the walkthrough?" : "Message"}
          required={!isDemo}
          error={errors.message}
          hint={isDemo ? "Optional. Tell us about your menu, current tools or the reports you need." : "Tell us about your restaurant, current setup and what you want to solve."}
        >
          <textarea
            id="lead-message"
            name="message"
            className="mk-input"
            rows={5}
            maxLength={2000}
            placeholder={isDemo ? "e.g. Two outlets in Hyderabad. We want better kitchen coordination and stock control." : "e.g. We run a 60-seat restaurant and want billing, KOT and stock in one system."}
            value={fields.message}
            onChange={set("message")}
            aria-invalid={!!errors.message}
            aria-required={isDemo ? undefined : "true"}
            aria-describedby={describedBy("message", "hint")}
          />
        </MkField>
        <p className="mt-1.5 text-right text-[11.5px] text-muted">{fields.message.length}/2000</p>
      </div>

      {serverError && (
        <div className="mt-5 rounded-[5px] border border-[#d6a3a3] bg-[#fbefee] px-4 py-3 text-[13.5px] leading-relaxed text-[#7a2b2b]" role="alert">
          {serverError}
        </div>
      )}

      <div className="mt-6 flex flex-col gap-4 border-t border-[color:var(--mk-line)] pt-5 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-md text-[12px] leading-relaxed text-muted">
          Your request is saved in KAROBIX and used only to respond to you. Read the{" "}
          <a href="/privacy" className="font-semibold text-brand-800 underline underline-offset-2">Privacy Policy</a>.
        </p>
        <button type="submit" disabled={busy} className={`${btnPrimary} w-full shrink-0 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto`}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
          {busy ? "Saving request..." : isDemo ? "Request a demo" : "Send enquiry"}
        </button>
      </div>
      <p className="mt-3 text-[11.5px] leading-relaxed text-muted">
        {isDemo
          ? "A demo request does not book a meeting automatically. The KAROBIX team will contact you to confirm a time."
          : "The KAROBIX team will respond using the details you share. Automatic email confirmation is not sent."}
      </p>
      <p className="mt-2 text-[11.5px] leading-relaxed text-muted">Need help? Email <a href={`mailto:${CONTACT_EMAIL}`} className="font-semibold text-brand-800 underline underline-offset-2">{CONTACT_EMAIL}</a> or call <a href={CONTACT_PHONE_HREF} className="font-semibold text-brand-800 underline underline-offset-2">{CONTACT_PHONE}</a>.</p>
    </form>
  );
}
