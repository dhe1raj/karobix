import { lazy, Suspense } from "react";
import { Link, Navigate, Route, Routes } from "react-router-dom";
import { RequireAuth, RequirePerm, RequireOnboardingAccess, RequirePlatform, RequireSignedIn, HomeRedirect } from "./components/guards";
import { Spinner } from "./components/ui";
import AdminLayout from "./layouts/AdminLayout";
import GoLayout from "./layouts/GoLayout";
import { SiteConfigProvider } from "./marketing/site-config";
import { APP_LOGIN_URL, IS_MARKETING_SITE, IS_PUBLIC_DEMO_SITE } from "./config";

// Route-level code splitting keeps the initial bundle small, especially for KAROBIX Go on phones.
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

const LoginPage = lazy(() => import("./pages/LoginPage"));
const PasswordResetPage = lazy(() => import("./pages/PasswordResetPage"));
const PlatformPage = lazy(() => import("./pages/PlatformPage"));
const StaffLogin = lazy(() => import("./pages/StaffLogin"));
const DashboardPage = lazy(() => import("./pages/DashboardPage"));
const PosPage = lazy(() => import("./pages/PosPage"));
const OrdersPage = lazy(() => import("./pages/OrdersPage"));
const TablesPage = lazy(() => import("./pages/TablesPage"));
const BillingPage = lazy(() => import("./pages/BillingPage"));
const InvoicesPage = lazy(() => import("./pages/InvoicesPage"));
const InvoiceDetailPage = lazy(() => import("./pages/InvoiceDetailPage"));
const PaymentsPage = lazy(() => import("./pages/PaymentsPage"));
const KitchenBoardPage = lazy(() => import("./pages/KitchenBoardPage"));
const MenuPage = lazy(() => import("./pages/MenuPage"));
const InventoryPage = lazy(() => import("./pages/InventoryPage"));
const SuppliersPage = lazy(() => import("./pages/SuppliersPage"));
const CustomersPage = lazy(() => import("./pages/CustomersPage"));
const EmployeesPage = lazy(() => import("./pages/EmployeesPage"));
const AttendancePage = lazy(() => import("./pages/AttendancePage"));
const ExpensesPage = lazy(() => import("./pages/ExpensesPage"));
const AnalyticsPage = lazy(() => import("./pages/AnalyticsPage"));
const ReportsPage = lazy(() => import("./pages/ReportsPage"));
const BranchesPage = lazy(() => import("./pages/BranchesPage"));
const IntegrationsPage = lazy(() => import("./pages/IntegrationsPage"));
const SettingsPage = lazy(() => import("./pages/SettingsPage"));
const AuditPage = lazy(() => import("./pages/AuditPage"));
const GoTablesPage = lazy(() => import("./pages/go/GoTablesPage"));
const GoMenuPage = lazy(() => import("./pages/go/GoMenuPage"));
const GoOrdersPage = lazy(() => import("./pages/go/GoOrdersPage"));
const GoHistoryPage = lazy(() => import("./pages/go/GoHistoryPage"));
const GoProfilePage = lazy(() => import("./pages/go/GoProfilePage"));
const ImportCentrePage = lazy(() => import("./pages/ImportCentrePage"));
const DocumentsPage = lazy(() => import("./pages/DocumentsPage"));
const OnboardingTrackerPage = lazy(() => import("./pages/OnboardingTrackerPage"));
const ImplementationPage = lazy(() => import("./pages/ImplementationPage"));
const HelpPage = lazy(() => import("./pages/HelpPage"));
const InvitePage = lazy(() => import("./pages/InvitePage"));
const DemoJourney = lazy(() => import("./pages/demo/DemoJourney"));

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
            className="inline-flex min-h-[48px] items-center justify-center rounded-[7px] bg-brand-500 px-5 text-[14px] font-bold text-[#211e1b] transition-colors hover:bg-brand-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
          >
            Back to the website
          </Link>
          {IS_MARKETING_SITE ? (
            <a href={APP_LOGIN_URL} className={signInClass}>
              Sign in to your workspace
            </a>
          ) : (
            <Link to="/login" className={signInClass}>
              Sign in to your workspace
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}

const marketingRoute = (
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
    <Route path="/faq" element={<FaqPage />} />
    <Route path="/contact" element={<ContactPage />} />
    <Route path="/book-demo" element={<BookDemoPage />} />
    <Route path="/privacy" element={<LegalPage kind="privacy" />} />
    <Route path="/terms" element={<LegalPage kind="terms" />} />
    <Route path="/cookies" element={<LegalPage kind="cookies" />} />
    <Route path="*" element={<NotFound />} />
  </Route>
);

export default function App() {
  // demo.karobix.in is a small guided product experience, not a copy of the full application.
  if (IS_PUBLIC_DEMO_SITE) {
    return (
      <Suspense fallback={<PageFallback />}>
        <Routes>
          <Route path="*" element={<DemoJourney />} />
        </Routes>
      </Suspense>
    );
  }

  // The static marketing build ships only public company pages; the app deployment keeps the full router.
  if (IS_MARKETING_SITE) {
    return (
      <Suspense fallback={<PageFallback />}>
        <Routes>{marketingRoute}</Routes>
      </Suspense>
    );
  }

  return (
    <Suspense fallback={<PageFallback />}>
      <Routes>
        {/* Public KAROBIX company website and product landing pages */}
        {marketingRoute}

        {/* Application entry and authentication */}
        <Route path="/app" element={<HomeRedirect />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/forgot-password" element={<PasswordResetPage />} />
        <Route path="/reset-password/:token" element={<PasswordResetPage />} />
        <Route path="/register" element={<Navigate to="/login" replace />} />
        <Route path="/go/login" element={<StaffLogin mode="go" />} />
        <Route path="/kitchen/login" element={<StaffLogin mode="kitchen" />} />
        <Route path="/onboarding" element={<Navigate to="/onboarding-tracker" replace />} />
        <Route path="/invite/:token" element={<InvitePage />} />
        <Route path="/platform" element={<RequirePlatform><PlatformPage /></RequirePlatform>} />

        {/* Signed-in owner/company administrator, or a signed-in prospect with no workspace: white-glove onboarding tracker */}
        <Route element={<RequireSignedIn />}>
          <Route path="/onboarding-tracker" element={<RequireOnboardingAccess><OnboardingTrackerPage /></RequireOnboardingAccess>} />
        </Route>

        {/* Signed-in users with a tenant */}
        <Route element={<RequireAuth />}>
          {/* Kitchen display (standalone, print-friendly) */}
          <Route path="/kitchen" element={<Navigate to="/kitchen/board" replace />} />
          <Route path="/kitchen/board" element={<RequirePerm perm="kot.view"><KitchenBoardPage /></RequirePerm>} />

          {/* KAROBIX Go waiter app (mobile shell). Only roles with go.access may enter. */}
          <Route path="/go" element={<RequirePerm perm="go.access"><GoLayout /></RequirePerm>}>
            <Route index element={<Navigate to="/go/tables" replace />} />
            <Route path="tables" element={<GoTablesPage />} />
            <Route path="menu" element={<GoMenuPage />} />
            <Route path="orders" element={<GoOrdersPage />} />
            <Route path="history" element={<GoHistoryPage />} />
            <Route path="profile" element={<GoProfilePage />} />
          </Route>

          {/* Back-office admin */}
          <Route element={<AdminLayout />}>
            <Route path="/dashboard" element={<RequirePerm perm="dashboard.view"><DashboardPage /></RequirePerm>} />
            <Route path="/pos" element={<RequirePerm perm="orders.create"><PosPage /></RequirePerm>} />
            <Route path="/orders" element={<RequirePerm perm="orders.view"><OrdersPage /></RequirePerm>} />
            <Route path="/tables" element={<RequirePerm perm="tables.view"><TablesPage /></RequirePerm>} />
            <Route path="/billing" element={<RequirePerm perm="billing.view"><BillingPage /></RequirePerm>} />
            <Route path="/invoices" element={<RequirePerm perm="billing.view"><InvoicesPage /></RequirePerm>} />
            <Route path="/invoices/:id" element={<RequirePerm perm="billing.view"><InvoiceDetailPage /></RequirePerm>} />
            <Route path="/payments" element={<RequirePerm perm="payments.view"><PaymentsPage /></RequirePerm>} />
            <Route path="/menu" element={<RequirePerm perm="menu.view"><MenuPage /></RequirePerm>} />
            <Route path="/inventory" element={<RequirePerm perm="inventory.view"><InventoryPage /></RequirePerm>} />
            <Route path="/suppliers" element={<RequirePerm perm="suppliers.view"><SuppliersPage /></RequirePerm>} />
            <Route path="/customers" element={<RequirePerm perm="customers.view"><CustomersPage /></RequirePerm>} />
            <Route path="/employees" element={<RequirePerm perm="employees.view"><EmployeesPage /></RequirePerm>} />
            <Route path="/attendance" element={<RequirePerm perm="attendance.view"><AttendancePage /></RequirePerm>} />
            <Route path="/expenses" element={<RequirePerm perm="expenses.view"><ExpensesPage /></RequirePerm>} />
            <Route path="/analytics" element={<RequirePerm perm="analytics.view"><AnalyticsPage /></RequirePerm>} />
            <Route path="/reports" element={<RequirePerm perm="reports.view"><ReportsPage /></RequirePerm>} />
            <Route path="/branches" element={<RequirePerm perm="branches.view"><BranchesPage /></RequirePerm>} />
            <Route path="/integrations" element={<RequirePerm perm="integrations.view"><IntegrationsPage /></RequirePerm>} />
            <Route path="/settings" element={<RequirePerm perm="settings.view"><SettingsPage /></RequirePerm>} />
            <Route path="/audit" element={<RequirePerm perm="audit.view"><AuditPage /></RequirePerm>} />
            <Route path="/imports" element={<RequirePerm perm="imports.view"><ImportCentrePage /></RequirePerm>} />
            <Route path="/documents" element={<RequirePerm perm="documents.view"><DocumentsPage /></RequirePerm>} />
            <Route path="/implementation" element={<RequirePerm perm="implementation.access"><ImplementationPage /></RequirePerm>} />
            <Route path="/help" element={<RequirePerm perm="help.view"><HelpPage /></RequirePerm>} />
          </Route>
        </Route>
      </Routes>
    </Suspense>
  );
}
