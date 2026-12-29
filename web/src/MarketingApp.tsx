import { lazy, Suspense } from "react";
import { Link, Route, Routes } from "react-router-dom";
import { SiteConfigProvider } from "./marketing/site-config";
import { APP_LOGIN_URL } from "./config";
import { Spinner } from "./components/ui";
import { LANDING_PAGES } from "./marketing/landing-pages";
import { ARTICLES } from "./marketing/articles";

// The static marketing build ships only public company pages. These chunks are not loaded on the app domain.
const MarketingLayout = lazy(() => import("./marketing/MarketingLayout"));
const HomePage = lazy(() => import("./pages/website/HomePage"));
const ProductPage = lazy(() => import("./pages/website/ProductPage"));
const FeaturesPage = lazy(() => import("./pages/website/FeaturesPage"));
const SolutionsPage = lazy(() => import("./pages/website/SolutionsPage"));
const AboutPage = lazy(() => import("./pages/website/AboutPage"));
const HowItWorksPage = lazy(() => import("./pages/website/HowItWorksPage"));
const ResourcesPage = lazy(() => import("./pages/website/ResourcesPage"));
const FaqPage = lazy(() => import("./pages/website/FaqPage"));
const ContactPage = lazy(() => import("./pages/website/ContactPage"));
const BookDemoPage = lazy(() => import("./pages/website/BookDemoPage"));
const LegalPage = lazy(() => import("./pages/website/LegalPage"));
const LandingPage = lazy(() => import("./pages/website/LandingPage"));
const ArticlePage = lazy(() => import("./pages/website/ArticlePage"));

function PageFallback() {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-canvas" role="status" aria-label="Loading page">
      <Spinner className="h-6 w-6 text-brand-500" />
    </div>
  );
}

function NotFound() {
  const signInClass =
    "inline-flex min-h-[48px] items-center justify-center rounded-[7px] border border-[#8f8276] bg-white px-5 text-[14px] font-bold text-ink-900 transition-colors hover:border-ink-900 hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700";
  return (
    <section className="bg-canvas">
      <div className="mk-wrap py-20 sm:py-28">
        <p className="mk-eyebrow">404 · Page not found</p>
        <h1 className="mk-display mt-5 max-w-3xl">This page does not exist.</h1>
        <p className="mk-lead mt-5 max-w-xl">
          The link may be wrong, or the page may have moved. Go back to the KAROBIX website, or sign in to your restaurant workspace.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Link
            to="/"
            className="inline-flex min-h-[48px] items-center justify-center rounded-[7px] bg-brand-500 px-5 text-[14px] font-bold text-white transition-colors hover:bg-brand-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
          >
            Back to the website
          </Link>
          <a href={APP_LOGIN_URL} className={signInClass}>
            Sign in to your workspace
          </a>
        </div>
      </div>
    </section>
  );
}

export default function MarketingApp() {
  return (
    <Suspense fallback={<PageFallback />}>
      <Routes>
        <Route
          element={
            <SiteConfigProvider>
              <MarketingLayout />
            </SiteConfigProvider>
          }
        >
          <Route path="/" element={<HomePage />} />
          <Route path="/product" element={<ProductPage />} />
          <Route path="/features" element={<FeaturesPage />} />
          <Route path="/solutions" element={<SolutionsPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/how-it-works" element={<HowItWorksPage />} />
          <Route path="/resources" element={<ResourcesPage />} />
          {ARTICLES.map((article) => (
            <Route key={article.slug} path={article.path} element={<ArticlePage article={article} />} />
          ))}
          {LANDING_PAGES.map((def) => (
            <Route key={def.path} path={def.path} element={<LandingPage def={def} />} />
          ))}
          <Route path="/faq" element={<FaqPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/book-demo" element={<BookDemoPage />} />
          <Route path="/privacy" element={<LegalPage kind="privacy" />} />
          <Route path="/terms" element={<LegalPage kind="terms" />} />
          <Route path="/cookies" element={<LegalPage kind="cookies" />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
