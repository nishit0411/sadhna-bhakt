/**
 * Admin roles.
 *
 *  - "admin"     — Super Admin: full access (create, edit, delete, change roles).
 *  - "sub_admin" — Sub Admin: sees every admin page and can export, but cannot
 *                  change anything. Enforced three times: hidden controls here,
 *                  /api/admin/* rejects non-GET requests, and database RLS only
 *                  grants sub_admin SELECT (supabase/migrations/20261130_sub_admin.sql).
 */
export const SUPER_ADMIN = "admin";
export const SUB_ADMIN = "sub_admin";

/** Either kind of admin — may open the /admin pages. */
export function isAdminRole(role) {
  return role === SUPER_ADMIN || role === SUB_ADMIN;
}

/** Roles a Super Admin can give from User Management (mentors are managed on the Mentors page). */
export const ASSIGNABLE_ROLES = ["devotee", SUB_ADMIN, SUPER_ADMIN];
