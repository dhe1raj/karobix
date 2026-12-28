import { Link } from "react-router-dom";
import { Mail, MapPin, Phone } from "lucide-react";
import { CONTACT_MOBILE_NUMBERS, telHref } from "../../config";
import { usePageMeta } from "../../marketing/seo";
import { useSiteConfig } from "../../marketing/site-config";
import LeadForm from "../../marketing/LeadForm";
import { ArrowLink, Container, CtaBand, Eyebrow, PageIntro } from "../../marketing/components";

export default function ContactPage() {
  usePageMeta("/contact");
  const config = useSiteConfig();

  return (
    <>
      <PageIntro
        eyebrow="Contact"
        title={
          <>
            Talk to the <span className="italic text-brand-700">KAROBIX team.</span>
          </>
        }
        lead="Ask a question about the product, onboarding, data import or your restaurant's workflow. Your message is saved in the KAROBIX system and the team replies using the details you share."
      />

      <section className="border-b border-[color:var(--mk-line)] bg-white">
        <Container className="py-12 sm:py-16 lg:py-20">
          <div className="grid gap-10 lg:grid-cols-[minmax(0,0.72fr)_minmax(0,1.28fr)] lg:gap-14">
            <div>
              <Eyebrow>Direct contact</Eyebrow>
              <h2 className="mk-h3 mt-3">Official contact details.</h2>
              <p className="mt-3 text-[14px] leading-relaxed text-ink-600">
                Reach the KAROBIX team by email or phone. The contact form below also reaches the same team. The office address is not published yet.
              </p>

              <div className="mt-6 border-t-2 border-ink-900">
                {[
                  { icon: Mail, label: "Email", value: config.contact.email, href: config.contact.email ? `mailto:${config.contact.email}` : null },
                  { icon: Phone, label: "Phone", value: config.contact.phone, href: config.contact.phone ? telHref(config.contact.phone) : null },
                  { icon: Phone, label: "Mobile", value: null, href: null },
                  { icon: MapPin, label: "Office address", value: config.contact.address, href: null },
                ].map((item) => (
                  <div key={item.label} className="flex items-start gap-3 border-b border-[color:var(--mk-line)] py-4">
                    <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] bg-brand-100 text-brand-800">
                      <item.icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[12.5px] font-semibold text-ink-500">{item.label}</p>
                      {item.label === "Mobile" ? (
                        <ul className="mt-1 flex flex-col">
                          {CONTACT_MOBILE_NUMBERS.map((mobile) => (
                            <li key={mobile}>
                              <a href={telHref(mobile)} aria-label={`Call KAROBIX at ${mobile}`} className="inline-flex min-h-[44px] items-center break-words text-[14.5px] font-semibold text-brand-800 underline underline-offset-2">{mobile}</a>
                            </li>
                          ))}
                        </ul>
                      ) : item.value ? (
                        item.href ? (
                          <a href={item.href} className="mt-1 inline-flex min-h-[44px] items-center break-words text-[14.5px] font-semibold text-brand-800 underline underline-offset-2">{item.value}</a>
                        ) : (
                          <p className="mt-1 break-words text-[14.5px] font-semibold text-ink-900">{item.value}</p>
                        )
                      ) : (
                        <p className="mt-1 text-[14px] font-medium text-ink-600">Pending approval</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-7">
                <h3 className="text-[12.5px] font-semibold text-ink-700">What happens after you write</h3>
                <ol className="mt-3 space-y-3">
                  {[
                    "Your message is validated and stored as a KAROBIX enquiry with a reference number.",
                    "The KAROBIX team reviews it and contacts you on the phone number or email you provided.",
                    "If you need a walkthrough, we confirm a demo time with you personally.",
                  ].map((text, index) => (
                    <li key={text} className="flex gap-3">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-100 text-[11px] font-bold text-brand-900">{index + 1}</span>
                      <p className="text-[13.5px] leading-relaxed text-ink-600">{text}</p>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="mt-7 border-l-2 border-brand-500 bg-canvas px-4 py-4">
                <p className="text-[12.5px] leading-relaxed text-ink-700">
                  No automatic email confirmation is sent. The website never claims an email was delivered. Your request is saved in the database, and a person responds.
                </p>
              </div>

              <div className="mt-7 flex flex-col gap-2.5 text-[13.5px]">
                <ArrowLink to="/book-demo">Prefer a product walkthrough? Book a demo</ArrowLink>
                <ArrowLink to="/faq">Check answers to common questions</ArrowLink>
              </div>
            </div>

            <div id="enquiry-form" className="scroll-mt-28">
              <div className="mb-5">
                <Eyebrow>Send an enquiry</Eyebrow>
                <h2 className="mk-h3 mt-2">Tell us what you need.</h2>
                <p className="mt-2 text-[14px] leading-relaxed text-ink-600">
                  Fields marked with <span className="font-bold text-brand-800">*</span> are required. It takes about two minutes.
                </p>
              </div>
              <LeadForm kind="enquiry" sourcePage="/contact" />
              <p className="mt-4 text-center text-[12.5px] text-muted lg:hidden">
                Looking for a demo instead? <Link to="/book-demo" className="font-semibold text-brand-800 underline underline-offset-2">Book a demo</Link>
              </p>
            </div>
          </div>
        </Container>
      </section>

      <CtaBand
        eyebrow="Want to see the product?"
        title="A walkthrough is often faster than a long email."
        text="Request a demo and tell us which part of your service you want to see first."
      />
    </>
  );
}
