import { useEffect, useState, Suspense } from "react";
import LoadingState from "../components/ui/LoadingState";
import { Outlet } from "react-router-dom";
import { LayoutDashboard, Users, FileBarChart, ChartNoAxesCombined, UserCog, GraduationCap, Eye } from "lucide-react";
import Navbar from "../components/layout/Navbar";
import Sidebar from "../components/layout/Sidebar";
import MobileNav from "../components/layout/MobileNav";
import DeveloperCredit from "../components/layout/DeveloperCredit";
import { useTranslation } from "../i18n/LanguageContext";
import { preloadPages } from "../utils/preloadPages";
import { useAuth } from "../context/AuthContext";

export default function AdminLayout() {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const { t } = useTranslation();
  const { isReadOnlyAdmin } = useAuth();

  // Download the other pages in the background so menu clicks switch instantly.
  useEffect(() => preloadPages("admin"), []);

  const NAV_ITEMS = [
    { label: t("nav.adminDashboard"), to: "/admin/dashboard", icon: LayoutDashboard, end: true },
    { label: t("nav.adminDevotees"), to: "/admin/devotees", icon: Users },
    { label: t("nav.adminAnalytics"), to: "/admin/analytics", icon: ChartNoAxesCombined },
    { label: t("nav.adminReports"), to: "/admin/reports", icon: FileBarChart },
    { label: t("nav.adminMentors"), to: "/admin/mentors", icon: GraduationCap },
    { label: t("nav.adminUserManagement"), shortLabel: t("nav.adminUsersShort"), to: "/admin/users", icon: UserCog },
  ];

  return (
    <div className="flex min-h-screen bg-cream-50">
      <Sidebar items={NAV_ITEMS} isOpen={mobileNavOpen} onClose={() => setMobileNavOpen(false)} />
      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <Navbar onMenuClick={() => setMobileNavOpen(true)} />
        <main className="flex-1 px-4 pb-24 pt-5 sm:px-6 sm:pb-10 lg:px-8">
          <div className="mx-auto w-full max-w-6xl">
            {isReadOnlyAdmin && (
              <div role="status" className="mb-5 flex items-start gap-2.5 rounded-2xl border border-saffron-300 bg-saffron-50 px-4 py-3 text-sm text-brown-800">
                <Eye className="mt-0.5 h-4 w-4 shrink-0 text-saffron-600" aria-hidden="true" />
                <span>{t("admin.viewOnlyBanner")}</span>
              </div>
            )}
            <Suspense fallback={<LoadingState />}><Outlet /></Suspense>
          </div>
          <DeveloperCredit className="mt-10 pb-2" />
        </main>
        <MobileNav items={NAV_ITEMS} />
      </div>
    </div>
  );
}
