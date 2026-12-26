import { usePageMeta } from "../../marketing/seo";
import Hero from "../../marketing/home/Hero";
import ProductEnvironment from "../../marketing/home/ProductEnvironment";
import Operations from "../../marketing/home/Operations";
import AboutSection from "../../marketing/home/AboutSection";
import ContactSection from "../../marketing/home/ContactSection";

export default function HomePage() {
  usePageMeta("/");

  return (
    <>
      <Hero />
      <ProductEnvironment />
      <Operations />
      <AboutSection />
      <ContactSection />
    </>
  );
}
