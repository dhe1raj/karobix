import { Link, Navigate, Route, Routes } from "react-router-dom";
import { RequireAuth, RequirePerm, RequirePlatform, HomeRedirect } from "./components/guards";
import { Brand } from "./components/Brand";
import { Button, Card } from "./components/ui";
import AdminLayout from "./layouts/AdminLayout";
import GoLayout from "./layouts/GoLayout";

import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import OnboardingPage from "./pages/OnboardingPage";
import PlatformPage from "./pages/PlatformPage";
import StaffLogin from "./pages/StaffLogin";
import DashboardPage from "./pages/DashboardPage";
import OrdersPage from "./pages/OrdersPage";
import TablesPage from "./pages/TablesPage";
import BillingPage from "./pages/BillingPage";
import InvoicesPage from "./pages/InvoicesPage";
import InvoiceDetailPage from "./pages/InvoiceDetailPage";
import PaymentsPage from "./pages/PaymentsPage";
import KitchenBoardPage from "./pages/KitchenBoardPage";
import MenuPage from "./pages/MenuPage";
import InventoryPage from "./pages/InventoryPage";
import SuppliersPage from "./pages/SuppliersPage";
import CustomersPage from "./pages/CustomersPage";
import EmployeesPage from "./pages/EmployeesPage";
import AttendancePage from "./pages/AttendancePage";
import ExpensesPage from "./pages/ExpensesPage";
import AnalyticsPage from "./pages/AnalyticsPage";
import ReportsPage from "./pages/ReportsPage";
import BranchesPage from "./pages/BranchesPage";
import IntegrationsPage from "./pages/IntegrationsPage";
import SettingsPage from "./pages/SettingsPage";
import AuditPage from "./pages/AuditPage";
import GoTablesPage from "./pages/go/GoTablesPage";
import GoMenuPage from "./pages/go/GoMenuPage";
import GoOrdersPage from "./pages/go/GoOrdersPage";
import GoHistoryPage from "./pages/go/GoHistoryPage";
import GoProfilePage from "./pages/go/GoProfilePage";

function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas p-4">
      <Card className="w-full max-w-md p-7 text-center">
        <div className="flex justify-center"><Brand /></div>
        <p className="mt-5 text-4xl font-bold tracking-tight text-slate-900">404</p>
        <h1 className="mt-1 text-base font-semibold text-slate-800">This page does not exist</h1>
        <p className="mt-1.5 text-sm text-slate-500">The link may be wrong, or the page moved. Use the button below to go back to your workspace.</p>
        <Link to="/" className="mt-5 inline-block"><Button>Go to my workspace</Button></Link>
      </Card>
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      {/* Public */}
      <Route path="/" element={<HomeRedirect />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/go/login" element={<StaffLogin mode="go" />} />
      <Route path="/kitchen/login" element={<StaffLogin mode="kitchen" />} />
      <Route path="/onboarding" element={<OnboardingPage />} />
      <Route path="/platform" element={<RequirePlatform><PlatformPage /></RequirePlatform>} />

      {/* Signed-in users with a tenant */}
      <Route element={<RequireAuth />}>
        {/* Kitchen display (standalone, print-friendly) */}
        <Route path="/kitchen" element={<Navigate to="/kitchen/board" replace />} />
        <Route path="/kitchen/board" element={<RequirePerm perm="kot.view"><KitchenBoardPage /></RequirePerm>} />

        {/* KAROBIX Go waiter app (mobile shell) */}
        <Route path="/go" element={<RequirePerm perm={["go.access", "orders.create", "tables.view"]}><GoLayout /></RequirePerm>}>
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
        </Route>
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
