import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import LoadingState from "../components/ui/LoadingState";
import { dashboardPathFor, isAdminRole } from "../utils/roles";

export default function ProtectedRoute({ role }) {
  const { isAuthenticated, isLoading, user } = useAuth();

  if (isLoading) return <LoadingState fullHeight label="Preparing your Sadhana space…" />;
  if (!isAuthenticated) return <Navigate to={role === "admin" ? "/admin/login" : "/login"} replace />;
  // Both Super Admin and Sub Admin open the /admin pages.
  const allowed = role === "admin" ? isAdminRole(user?.role) : user?.role === role;
  if (role && !allowed) {
    return <Navigate to={dashboardPathFor(user?.role)} replace />;
  }

  return <Outlet />;
}
