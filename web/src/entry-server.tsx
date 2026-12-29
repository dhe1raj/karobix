import { renderToString } from "react-dom/server";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import MarketingLayout from "./marketing/MarketingLayout";
import { SiteConfigProvider } from "./marketing/site-config";
import HomePage from "./pages/website/HomePage";
import ProductPage from "./pages/website/ProductPage";
import FeaturesPage from "./pages/website/FeaturesPage";
import SolutionsPage from "./pages/website/SolutionsPage";
import AboutPage from "./pages/website/AboutPage";
import HowItWorksPage from "./pages/website/HowItWorksPage";
import ResourcesPage from "./pages/website/ResourcesPage";
import FaqPage from "./pages/website/FaqPage";
import ContactPage from "./pages/website/ContactPage";
import BookDemoPage from "./pages/website/BookDemoPage";
import LegalPage from "./pages/website/LegalPage";
import LandingPage from "./pages/website/LandingPage";
import ArticlePage from "./pages/website/ArticlePage";
import { LANDING_PAGES } from "./marketing/landing-pages";
import { ARTICLES } from "./marketing/articles";

function pageFor(path: string) {
  switch (path) {
    case "/":
      return <HomePage />;
    case "/product":
      return <ProductPage />;
    case "/features":
      return <FeaturesPage />;
    case "/solutions":
      return <SolutionsPage />;
    case "/about":
      return <AboutPage />;
    case "/how-it-works":
      return <HowItWorksPage />;
    case "/resources":
      return <ResourcesPage />;
    case "/faq":
      return <FaqPage />;
    case "/contact":
      return <ContactPage />;
    case "/book-demo":
      return <BookDemoPage />;
    case "/privacy":
      return <LegalPage kind="privacy" />;
    case "/terms":
      return <LegalPage kind="terms" />;
    case "/cookies":
      return <LegalPage kind="cookies" />;
    default: {
      const landing = LANDING_PAGES.find((p) => p.path === path);
      if (landing) return <LandingPage def={landing} />;
      const article = ARTICLES.find((a) => a.path === path);
      if (article) return <ArticlePage article={article} />;
      return null;
    }
  }
}

/** Build-time static markup for a public marketing page. Used only by the Vite marketing build. */
export function render(path: string): string {
  const element = pageFor(path);
  if (!element) return "";
  return renderToString(
    <MemoryRouter initialEntries={[path]}>
      <SiteConfigProvider>
        <Routes>
          <Route element={<MarketingLayout />}>
            <Route path="*" element={element} />
          </Route>
        </Routes>
      </SiteConfigProvider>
    </MemoryRouter>,
  );
}
