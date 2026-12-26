import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { Container } from "../components";

const PRINCIPLES = [
  {
    index: "01",
    title: "One shared record",
    text: "The floor, counter, kitchen and owner desk read the same transaction data.",
  },
  {
    index: "02",
    title: "Clear limits",
    text: "No live payment gateway, no automatic email or SMS, and no features we cannot show you in the product.",
  },
  {
    index: "03",
    title: "Owner in control",
    text: "Branch access and roles are enforced on the server. Sensitive actions leave an audit trail.",
  },
];

export default function AboutSection() {
  return (
    <section id="about" className="mk-about" aria-labelledby="about-title">
      <Container>
        <div className="mk-about-route">
          <span>03 / Why KAROBIX</span>
          <i aria-hidden="true" />
          <span>Built in India / for the pace of service</span>
        </div>

        <div className="mk-about-grid">
          <div className="mk-about-lead">
            <h2 id="about-title" className="mk-display-sm">
              Built around the pace of a <em>real service.</em>
            </h2>
            <p className="mk-about-quote">
              The order, the ticket, the bill, the stock movement and the report should all describe the same event.
            </p>
            <p className="mk-about-body">
              KAROBIX is a connected restaurant operating system for Indian food businesses. It joins the floor, the counter, the kitchen, the store room and the owner&apos;s desk on one shared record.
            </p>
            <Link to="/about" className="mk-text-link">
              Read about KAROBIX <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <ol className="mk-about-principles">
            {PRINCIPLES.map((principle) => (
              <li key={principle.title} className="mk-about-principle">
                <span className="mk-about-num">{principle.index}</span>
                <div>
                  <h3>{principle.title}</h3>
                  <p>{principle.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </Container>
    </section>
  );
}
