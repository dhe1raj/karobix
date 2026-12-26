import { usePageMeta } from "../../marketing/seo";
import { useSiteConfig } from "../../marketing/site-config";
import { ArrowLink, Container, PageIntro } from "../../marketing/components";

type LegalKind = "privacy" | "terms" | "cookies";

interface LegalSection {
  id: string;
  title: string;
  paragraphs?: string[];
  bullets?: string[];
}

const UPDATED = "25 December 2026";

function contactBlock(config: ReturnType<typeof useSiteConfig>) {
  return (
    <dl className="mt-3 grid gap-2 border-t border-ink-900 pt-4 text-[13.5px] sm:grid-cols-2">
      {[
        { label: "Legal entity", value: config.legalName || "Pending approval", href: null },
        { label: "Registered address", value: config.contact.address || "Pending approval", href: null },
        { label: "Official email", value: config.contact.email || "Pending approval", href: config.contact.email ? `mailto:${config.contact.email}` : null },
        { label: "Official phone", value: config.contact.phone || "Pending approval", href: config.contact.phone ? `tel:${config.contact.phone.replace(/[^\d+]/g, "")}` : null },
      ].map((item) => (
        <div key={item.label}>
          <dt className="text-[10.5px] font-bold uppercase tracking-[0.13em] text-muted">{item.label}</dt>
          <dd className={`mt-0.5 font-semibold ${item.value === "Pending approval" ? "text-ink-600" : "text-ink-900"}`}>
            {item.href ? <a href={item.href} className="text-brand-800 underline underline-offset-2">{item.value}</a> : item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function sectionsFor(kind: LegalKind, config: ReturnType<typeof useSiteConfig>): LegalSection[] {
  const email = config.contact.email || "the official email address once approved";

  if (kind === "privacy") {
    return [
      {
        id: "who-we-are",
        title: "1. Who we are",
        paragraphs: [
          "KAROBIX is a restaurant software product. This Privacy Policy explains how information is handled when you visit this public website, send an enquiry or demo request, or use a KAROBIX restaurant workspace.",
          "The legal entity that operates KAROBIX and its registered address are pending approval. Privacy questions can be sent through the contact form on this website or to the official email listed on the Contact page.",
        ],
      },
      {
        id: "scope",
        title: "2. Scope of this policy",
        paragraphs: [
          "This policy covers this public website and the KAROBIX platform. Where a restaurant uses KAROBIX to run its business, the restaurant decides what customer, staff and transaction data it enters. In that context the restaurant is responsible for its own data and for responding to its customers and employees; KAROBIX processes that data to provide the service.",
          "A separate agreement between KAROBIX and a restaurant, once issued and approved, may add further terms about data processing and retention. This draft policy does not replace such an agreement.",
        ],
      },
      {
        id: "information-we-collect",
        title: "3. Information we collect",
        bullets: [
          "Enquiry and demo request details: your name, restaurant or business name, phone number, email address, business type, number of branches, message and, for a demo request, any preferred date and time you choose. The page you submitted from and a reference number are stored with the request.",
          "Security and abuse-prevention data: basic request information such as IP address and browser details may be processed briefly to apply rate limits, detect spam or duplicate submissions and protect the service. Spam honeypot fields are checked automatically.",
          "Workspace data: if you create or use a restaurant account, the business records you enter are stored to provide the service. This can include orders, invoices, payments, stock records, customer profiles, employee work records and uploaded documents. KAROBIX does not collect or store card numbers, CVV or other card credentials.",
          "Cookies and browser storage: a session cookie is used to keep signed-in users signed in. KAROBIX Go stores a local copy of floor and menu data and any queued offline orders in the browser so service can continue when the network drops. See the Cookie Policy for detail.",
        ],
      },
      {
        id: "how-we-use",
        title: "4. How we use information",
        bullets: [
          "To read and respond to enquiries and demo requests using the phone number or email you provided.",
          "To create, secure and operate restaurant workspaces, including sign-in, permissions, branch scope and audit history.",
          "To prevent spam, duplicate submissions, abuse and unauthorised access.",
          "To produce the reports and records a restaurant asks the platform to calculate from its own data.",
          "To comply with applicable law and respond to lawful requests.",
        ],
        paragraphs: [
          "We do not sell personal data, and we do not use website enquiries for third-party advertising.",
        ],
      },
      {
        id: "consent",
        title: "5. Consent and your choices",
        paragraphs: [
          "When you submit the contact or demo form, you consent to KAROBIX storing those details and contacting you about your request. You can withdraw consent at any time by contacting us through the contact form. Withdrawing consent does not affect processing that already happened or processing required by law.",
          "Restaurant staff should contact their employer about data held inside a restaurant workspace, because the restaurant controls that data. Where KAROBIX must act on such a request, we will direct it to the relevant restaurant.",
        ],
      },
      {
        id: "sharing",
        title: "6. Sharing information",
        bullets: [
          "Service providers: we use infrastructure providers for application hosting, database and file storage, which process data on our instructions. The current development environment uses Supabase for its PostgreSQL database where configured.",
          "Authorised KAROBIX administrators: access to stored website leads is restricted to authorised platform administrators. Restaurant operational data is tenant-isolated.",
          "Owner-approved specialists: a restaurant owner may authorise time-limited access for a KAROBIX implementation specialist, with separate choices for financial and employee data.",
          "Legal reasons: we may disclose information where required by law or to protect rights, safety and security.",
        ],
        paragraphs: ["We do not share personal data with advertisers or data brokers."],
      },
      {
        id: "retention",
        title: "7. How long we keep information",
        paragraphs: [
          "Website enquiries and demo requests are kept only while they are useful for responding and for reasonable business follow-up, unless a longer period is required by law. You may ask us to delete your request where no legal obligation requires us to keep it.",
          "Restaurant workspace records are kept while the account is active and as agreed with the restaurant. Uploaded source documents are stored privately in the Document Centre; retention is configurable and an authorised user can purge expired documents manually.",
          "Backups and security logs are kept for a limited operational period and then overwritten or deleted.",
        ],
      },
      {
        id: "security",
        title: "8. How we protect information",
        bullets: [
          "Passwords are hashed with Argon2id and signed-in sessions use secure, HttpOnly cookies.",
          "Server-side checks enforce authentication, role permissions, branch scope and tenant ownership on every API request.",
          "Platform administrators are separate from restaurant staff and cannot open a restaurant's operational pages. Stored website leads are visible only to authorised platform administrators through protected endpoints; there is no public endpoint to read them.",
          "Payment gateway credentials, when configured for future use, are encrypted on the server and never returned to the browser. No card data is stored.",
          "Sensitive actions are written to an append-only audit trail, and document downloads require authentication and are logged.",
        ],
        paragraphs: [
          "No method of transmission or storage is completely secure. If a data breach occurs that affects personal data, we will take steps to contain it and notify affected parties and authorities where required.",
        ],
      },
      {
        id: "your-rights",
        title: "9. Your rights",
        paragraphs: [
          "Subject to applicable law, you may ask for access to the personal information we hold about you, ask us to correct it, ask us to delete it, or withdraw consent to be contacted. Send requests through the contact form. We may need to verify your identity before acting on a request.",
          "If you are a customer or employee of a restaurant using KAROBIX, please contact that restaurant first; it controls the record.",
        ],
      },
      {
        id: "children",
        title: "10. Children",
        paragraphs: ["This website and KAROBIX are intended for businesses and are not directed to children. We do not knowingly collect personal information from children."],
      },
      {
        id: "changes",
        title: "11. Changes to this policy",
        paragraphs: ["We may update this policy as the company, product or legal requirements change. The updated date on this page shows the working draft date. Material changes will be made clear on this page."],
      },
      {
        id: "contact",
        title: "12. Contact us",
        paragraphs: [`For privacy questions, email ${email} or use the contact form on this website. Grievance and data protection contact details will be published here when confirmed.`],
      },
    ];
  }

  if (kind === "terms") {
    return [
      {
        id: "acceptance",
        title: "1. Acceptance of these terms",
        paragraphs: [
          "These Terms of Service govern your use of the KAROBIX public website and any KAROBIX workspace made available to you. By using this website, submitting a form or using a workspace, you agree to these terms. If you are using KAROBIX for a restaurant, you confirm that you are authorised to act for that business.",
          "This is a working draft. Final terms should be reviewed by legal counsel once the official legal entity, address and jurisdiction are approved by the owner.",
        ],
      },
      {
        id: "identity",
        title: "2. Company identity",
        paragraphs: ["KAROBIX is the product name used on this website. The legal entity, registration details and registered address are pending approval and will be inserted here once confirmed. Official contact details are published on the Contact page. Nothing on this website should be read as a claim of incorporation, certification or registration that has not been published."],
      },
      {
        id: "website-purpose",
        title: "3. Website purpose and information",
        paragraphs: [
          "This website introduces KAROBIX, describes its current modules and lets you send enquiries or demo requests. Product descriptions reflect the current build and identify capabilities that are not included. We may update descriptions, screens and features as the product changes.",
          "Product screens shown on this website are captured from the running KAROBIX application using sample demo data. They are marked as actual screens with sample data, not as customer results or testimonials.",
        ],
      },
      {
        id: "enquiries-demos",
        title: "4. Enquiries and demo requests",
        bullets: [
          "Submitting a contact or demo form saves your details as an enquiry or demo request in the KAROBIX database. It is not a confirmed booking or contract.",
          "A preferred date and time is a preference only. A meeting exists only when the KAROBIX team confirms it with you.",
          "No automatic email confirmation or calendar invitation is sent by the website, and no fee is collected through these forms.",
          "The team may contact you using the phone number or email you provide, including to clarify your request or arrange a walkthrough.",
        ],
      },
      {
        id: "accounts",
        title: "5. Workspaces and acceptable use",
        paragraphs: [
          "Access to a KAROBIX workspace may require an account and may be subject to a separate agreement. Keep your sign-in details secure and tell your business owner or KAROBIX support promptly if you believe an account is compromised. You are responsible for activity under your account.",
          "You may not attempt to access another business's records, bypass permissions, disrupt the service, upload malicious files, scrape the service or use it to violate the law. We may suspend access to protect the service, a business or other users.",
          "A restaurant is responsible for the accuracy of its records, its tax configuration and its compliance with tax and accounting requirements. Confirm tax settings with your own accountant before use.",
        ],
      },
      {
        id: "product-limits",
        title: "6. Product limits and third-party services",
        bullets: [
          "KAROBIX records payments and runs clearly labelled sandbox gateway simulations. It does not process live payment gateway transactions, hold funds, or initiate live gateway refunds in the current build.",
          "KAROBIX does not currently connect to food aggregators, WhatsApp or SMS messaging, or accounting software. Notifications are in-app only.",
          "KAROBIX Go is an installable web app. A native Android package is not distributed.",
          "Any third-party service you choose to use remains subject to its own terms and privacy practices.",
        ],
      },
      {
        id: "ip",
        title: "7. Intellectual property",
        paragraphs: ["The KAROBIX name, logo, website design, written content, software, screens and documentation are owned by the KAROBIX business or its licensors. You may not copy, modify, resell or redistribute them without written permission, except for your own internal evaluation or as allowed by law. Third-party names or marks remain the property of their owners."],
      },
      {
        id: "disclaimer",
        title: "8. Disclaimers",
        paragraphs: [
          "This website is provided for general information and is kept as accurate as we reasonably can. Features and limits are described honestly, but the website is provided on an as-is basis without warranties of any kind to the extent permitted by law.",
          "Nothing on this website is legal, tax or accounting advice. Product availability, roadmap items and third-party integrations may change. Any planned capability is not sold or promised as available today.",
        ],
      },
      {
        id: "liability",
        title: "9. Limitation of liability",
        paragraphs: ["To the fullest extent permitted by applicable law, KAROBIX and its team will not be liable for indirect, incidental, special or consequential losses, or for loss of profits, revenue, data or goodwill arising from use of this website or any free evaluation of the service. Nothing in these terms limits liability that cannot lawfully be limited. Final liability terms remain subject to legal review."],
      },
      {
        id: "termination",
        title: "10. Suspension and termination",
        paragraphs: ["We may suspend or end access to a workspace or the public website where these terms are breached, where required by law, or to protect security or other users. Where reasonable, we will give notice. A restaurant's own data can be exported before closure where the product allows and a separate agreement may set out the process."],
      },
      {
        id: "law",
        title: "11. Governing law and disputes",
        paragraphs: ["[Governing law, jurisdiction and dispute resolution wording are pending approval by the owner's legal counsel. Do not treat this paragraph as final legal terms.]"],
      },
      {
        id: "changes-contact",
        title: "12. Changes and contact",
        paragraphs: [`We may update these terms as the business and product develop. The working draft date on this page shows the current version. Questions about these terms can be sent through the contact form or to ${email} once the official email is approved.`],
      },
    ];
  }

  // Cookie Policy
  return [
    {
      id: "overview",
      title: "1. Overview",
      paragraphs: [
        "This Cookie Policy explains how KAROBIX uses cookies and similar browser storage on the public website and in the application. It is a working draft and should be reviewed with the rest of the legal pages once official company details are approved.",
      ],
    },
    {
      id: "what-are-cookies",
      title: "2. What cookies and browser storage are",
      paragraphs: [
        "Cookies are small text files a website stores in your browser. Similar technologies include localStorage and IndexedDB, which keep data inside the browser rather than sending it with every request. KAROBIX uses both where needed to run the service.",
      ],
    },
    {
      id: "essential",
      title: "3. Strictly necessary cookies",
      bullets: [
        "A session cookie keeps you signed in to your KAROBIX workspace after login. It is HttpOnly and SameSite to reduce security risks. Without it, sign-in and protected screens cannot work.",
        "Security and rate-limiting measures may rely on short-lived request information to protect forms and accounts from abuse. These are used for service security, not advertising.",
      ],
      paragraphs: ["Strictly necessary cookies cannot be switched off through a consent banner because the service cannot work without them. You can block them in your browser, but login and workspace features will stop working."],
    },
    {
      id: "local-storage",
      title: "4. Browser storage used by the product",
      bullets: [
        "KAROBIX Go caches a local copy of the floor plan and menu so waiters can keep viewing them when the network is weak.",
        "New orders created while offline are kept in a local queue in the browser until they sync. Once synced, the queue entry is cleared.",
        "The app may keep basic interface preferences in the browser so screens behave consistently between visits.",
      ],
      paragraphs: ["This storage stays on the device you use. Clear site data in your browser to remove it; unsynced offline orders would be lost if you clear data before they sync."],
    },
    {
      id: "analytics-ads",
      title: "5. Analytics, advertising and third parties",
      paragraphs: [
        "The current website does not use advertising cookies, cross-site tracking pixels or third-party marketing cookies. We do not sell data to advertisers.",
        "If we add privacy-respecting analytics in future, this policy will be updated before or when it is introduced, with a way to manage your choice where required. Core infrastructure providers such as hosting and database services process data to run the service under our instructions and are not used for advertising.",
      ],
    },
    {
      id: "preferences",
      title: "6. Managing cookies and storage",
      bullets: [
        "Most browsers let you block or delete cookies and site data from their settings. The exact steps depend on the browser and device.",
        "Blocking the session cookie means you cannot sign in to KAROBIX or use protected screens.",
        "Clearing site data on a waiter's phone removes cached floor and menu data and any orders still waiting to sync. Ask them to sync before clearing data.",
        "Because there are currently no analytics or advertising cookies, there is no separate cookie-consent preference to set on this website.",
      ],
    },
    {
      id: "contact",
      title: "7. Contact",
      paragraphs: [`If you have a question about cookies or browser storage, use the contact form on this website or email ${email}. This policy will be updated once the remaining legal details are confirmed.`],
    },
  ];
}

const META: Record<LegalKind, { path: string; eyebrow: string; title: React.ReactNode; lead: string }> = {
  privacy: {
    path: "/privacy",
    eyebrow: "Legal · Privacy",
    title: <>Privacy <span className="italic text-brand-700">Policy.</span></>,
    lead: "How KAROBIX handles information when you use this website, send an enquiry or run a restaurant workspace. This is a working draft with clearly marked placeholders for details awaiting owner approval.",
  },
  terms: {
    path: "/terms",
    eyebrow: "Legal · Terms",
    title: <>Terms of <span className="italic text-brand-700">Service.</span></>,
    lead: "The working terms for using this website and the KAROBIX platform. Legal identity, jurisdiction and final wording are pending review by the owner's legal counsel.",
  },
  cookies: {
    path: "/cookies",
    eyebrow: "Legal · Cookies",
    title: <>Cookie <span className="italic text-brand-700">Policy.</span></>,
    lead: "What cookies and browser storage KAROBIX uses, why they are needed and what is not used. This is a working draft for legal review.",
  },
};

export default function LegalPage({ kind }: { kind: LegalKind }) {
  const config = useSiteConfig();
  const meta = META[kind];
  usePageMeta(meta.path);
  const sections = sectionsFor(kind, config);
  const otherPages: [LegalKind, string][] = kind === "privacy" ? [["terms", "Terms of Service"], ["cookies", "Cookie Policy"]] : kind === "terms" ? [["privacy", "Privacy Policy"], ["cookies", "Cookie Policy"]] : [["privacy", "Privacy Policy"], ["terms", "Terms of Service"]];

  return (
    <>
      <PageIntro eyebrow={meta.eyebrow} title={meta.title} lead={meta.lead}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[color:var(--mk-line)] pt-4 text-[12.5px] text-muted">
          <span>Working draft · Updated {UPDATED}</span>
          <span className="hidden h-3 w-px bg-[var(--mk-line-strong)] sm:inline-block" aria-hidden="true" />
          <span>Legal review pending</span>
        </div>
      </PageIntro>

      <section className="border-b border-[color:var(--mk-line)] bg-white">
        <Container className="py-10 sm:py-14">
          <div className="mb-9 border-l-2 border-brand-500 bg-canvas px-4 py-4 sm:px-5">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-brand-800">Legal review placeholder</p>
            <p className="mt-1.5 max-w-4xl text-[13.5px] leading-relaxed text-ink-700">
              This document is a working draft prepared for the KAROBIX website. It must be reviewed and approved by a qualified legal professional once the official legal entity, registered address, contact details and jurisdiction are confirmed. It is not a certification, registration or compliance claim, and bracketed or “Pending approval” items are not final legal information.
            </p>
          </div>

          <div className="grid gap-10 lg:grid-cols-[minmax(0,0.5fr)_minmax(0,1.5fr)] lg:gap-14">
            <aside className="hidden lg:block">
              <div className="sticky top-28 border-t-2 border-ink-900 pt-4">
                <p className="text-[10.5px] font-bold uppercase tracking-[0.15em] text-muted">On this page</p>
                <ol className="mt-3 space-y-2">
                  {sections.map((section) => (
                    <li key={section.id}>
                      <a href={`#${section.id}`} className="block border-b border-[color:var(--mk-line)] py-2 text-[13px] font-semibold leading-snug text-ink-700 hover:text-brand-800">
                        {section.title}
                      </a>
                    </li>
                  ))}
                </ol>
                <div className="mt-5">
                  <p className="text-[10.5px] font-bold uppercase tracking-[0.15em] text-muted">Other legal pages</p>
                  <div className="mt-2.5 flex flex-col gap-2">
                    {otherPages.map(([otherKind, label]) => (
                      <ArrowLink key={otherKind} to={META[otherKind].path}>{label}</ArrowLink>
                    ))}
                  </div>
                </div>
              </div>
            </aside>

            <div>
              <div className="rounded-[8px] border border-[color:var(--mk-line-strong)] bg-canvas p-5">
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink-900">Contact and identity placeholders</p>
                {contactBlock(config)}
                <p className="mt-3 text-[12px] leading-relaxed text-muted">These values are filled automatically from the site configuration once approved. Pending fields are not contact details.</p>
              </div>

              <div className="mt-9 space-y-9">
                {sections.map((section) => (
                  <section key={section.id} id={section.id} className="scroll-mt-28">
                    <h2 className="text-[20px] font-bold tracking-tight text-ink-900 sm:text-[22px]">{section.title}</h2>
                    {section.paragraphs?.map((paragraph) => (
                      <p key={paragraph} className="mt-3 max-w-[74ch] text-[14.5px] leading-[1.75] text-ink-600">{paragraph}</p>
                    ))}
                    {section.bullets && (
                      <ul className="mt-4 space-y-2.5">
                        {section.bullets.map((bullet) => (
                          <li key={bullet} className="flex items-start gap-3 text-[14.5px] leading-[1.7] text-ink-600">
                            <span className="mt-[10px] h-[5px] w-[5px] shrink-0 rounded-full bg-brand-600" aria-hidden="true" />
                            <span className="max-w-[72ch]">{bullet}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                ))}
              </div>

              <div className="mt-10 flex flex-wrap gap-4 border-t border-[color:var(--mk-line)] pt-6">
                <ArrowLink to="/contact">Contact the KAROBIX team</ArrowLink>
                <ArrowLink to="/faq">Read the FAQ</ArrowLink>
              </div>
              <div className="mt-5 flex flex-wrap gap-4 lg:hidden">
                {otherPages.map(([otherKind, label]) => (
                  <ArrowLink key={otherKind} to={META[otherKind].path}>{label}</ArrowLink>
                ))}
              </div>
            </div>
          </div>
        </Container>
      </section>
    </>
  );
}
