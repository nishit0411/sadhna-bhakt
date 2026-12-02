import { useEffect, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import {
  ArrowLeft,
  ShieldCheck,
  ShieldAlert,
  KeyRound,
  Trash2,
  Pencil,
  Save,
  X,
  TriangleAlert,
  Fingerprint,
  UserCog,
} from "lucide-react";
import { getUserById, deleteUserAccount, adminChangeEmail, adminChangePassword, clearUserListCache, setUserRole } from "../../services/adminUserService";
import { updateProfile, requestPasswordReset } from "../../services/authService";
import { useToast } from "../../context/ToastContext";
import { useAuth } from "../../context/AuthContext";
import { ASSIGNABLE_ROLES } from "../../utils/roles";
import Select from "../../components/ui/Select";
import { useTranslation } from "../../i18n/LanguageContext";
import { friendlyErrorMessage } from "../../utils/friendlyError";
import { GURUDEV_OPTIONS, INITIATION_STAGES, PHONE_PATTERN } from "../Register";
import { formatMentorNames, MENTOR_OPTIONS } from "../../data/mentorList";
import PageHeader from "../../components/layout/PageHeader";
import Card from "../../components/ui/Card";
import Input from "../../components/ui/Input";
import FormInput from "../../components/FormInput";
import DobInput from "../../components/DobInput";
import FormSelect from "../../components/FormSelect";
import GenderSelector from "../../components/GenderSelector";
import CheckboxGroup from "../../components/sadhana/CheckboxGroup";
import Button from "../../components/ui/Button";
import Modal from "../../components/ui/Modal";
import { useUnsavedChangesGuard } from "../../hooks/useUnsavedChangesGuard";
import LoadingState from "../../components/ui/LoadingState";

const PRESET_GURUDEVS = GURUDEV_OPTIONS.filter((g) => g !== "Other");

function splitGurudev(storedName) {
  if (!storedName) return { gurudevName: "", gurudevOther: "" };
  if (PRESET_GURUDEVS.includes(storedName)) return { gurudevName: storedName, gurudevOther: "" };
  return { gurudevName: "Other", gurudevOther: storedName };
}

function buildFormFromProfile(p) {
  const { gurudevName, gurudevOther } = splitGurudev(p?.gurudevName);
  return {
    firstName: p?.firstName ?? "",
    lastName: p?.lastName ?? "",
    dob: p?.dob ?? "",
    spiritualName: p?.spiritualName ?? "",
    gurudevName,
    gurudevOther,
    dikshaStage: p?.dikshaStage ?? "",
    initiationDateMode: p?.initiationYear && !p?.initiationDate ? "year" : "full",
    initiationDate: p?.initiationDate ?? "",
    initiationYear: p?.initiationYear ?? "",
    sex: p?.sex ?? "",
    city: p?.city ?? "",
    centre: p?.centre ?? "",
    mentor: p?.mentorNames ?? [],
    mentorOther: p?.mentorOther ?? "",
    mobileNumber: p?.mobileNumber ?? "",
  };
}

function formatDateTime(iso) {
  if (!iso) return null;
  return new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
}

export default function UserDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { addToast } = useToast();
  const { t } = useTranslation();
  // Sub Admin sees this page read-only; only a Super Admin gets edit / account / access controls.
  const { user: me, isReadOnlyAdmin, isSuperAdmin } = useAuth();

  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  const [isEditing, setIsEditing] = useState(false);
  const [form, setForm] = useState(() => buildFormFromProfile(null));
  const [errors, setErrors] = useState({});
  const [isSaving, setIsSaving] = useState(false);
  const [isSendingReset, setIsSendingReset] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [roleDraft, setRoleDraft] = useState(null); // access level picked but not yet applied
  const [isRoleConfirmOpen, setIsRoleConfirmOpen] = useState(false);
  const [isSavingRole, setIsSavingRole] = useState(false);

  // --- Account Management (admin-initiated credential changes) -------------
  // Both submit to /api/admin/credentials, which re-verifies the admin
  // server-side and holds the only copy of the service-role key. The password
  // lives in this component's state just long enough to be sent, and is
  // cleared immediately afterwards — it is never persisted or displayed back.
  const [acct, setAcct] = useState({ email: "", password: "", confirm: "" });
  const [acctErr, setAcctErr] = useState({});
  const [acctBusy, setAcctBusy] = useState(false);
  const [confirmKind, setConfirmKind] = useState(null); // 'email' | 'password'

  function askEmail() {
    const clean = acct.email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) return setAcctErr({ email: t("admin.acctErrEmail") });
    setAcctErr({}); setConfirmKind("email");
  }
  function askPassword() {
    if (acct.password.length < 6) return setAcctErr({ password: t("admin.acctErrPw") });
    if (acct.password !== acct.confirm) return setAcctErr({ confirm: t("admin.acctErrMatch") });
    setAcctErr({}); setConfirmKind("password");
  }
  async function runCredentialChange() {
    setAcctBusy(true);
    try {
      if (confirmKind === "email") {
        const r = await adminChangeEmail(id, acct.email.trim().toLowerCase());
        setUser((u) => (u ? { ...u, email: r.email } : u));
        setAcct((a) => ({ ...a, email: "" }));
        addToast(t("admin.acctEmailDone"), "success");
      } else {
        await adminChangePassword(id, acct.password);
        setAcct((a) => ({ ...a, password: "", confirm: "" }));
        addToast(t("admin.acctPwDone"), "success");
      }
      setConfirmKind(null);
    } catch (err) {
      addToast(friendlyErrorMessage(err, t), "error");
    } finally {
      setAcctBusy(false);
    }
  }
  const [isDeleting, setIsDeleting] = useState(false);

  function load() {
    setIsLoading(true);
    getUserById(id)
      .then(({ user }) => {
        if (!user) {
          setLoadError("This user could not be found.");
        } else {
          setUser(user);
          setForm(buildFormFromProfile(user.profile));
          setLoadError(null);
        }
        setIsLoading(false);
      })
      .catch((err) => {
        setLoadError(friendlyErrorMessage(err, t));
        setIsLoading(false);
      });
  }

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(load, [id]);

  function setField(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: undefined }));
  }

  function handleChange(e) {
    setField(e.target.name, e.target.value);
  }

  function validate() {
    const next = {};
    if (!form.firstName.trim()) next.firstName = "Please enter a first name.";
    if (!form.lastName.trim()) next.lastName = "Please enter a last name.";
    if (form.gurudevName === "Other" && !form.gurudevOther.trim()) next.gurudevOther = "Please specify the Gurudev name.";
    if (form.mentor.includes("Other") && !form.mentorOther.trim()) next.mentorOther = "Please specify the mentor name.";
    if (form.mobileNumber && !PHONE_PATTERN.test(form.mobileNumber.trim())) next.mobileNumber = "Please enter a valid mobile number.";
    return next;
  }

  /** Resolves true when saved (used by the Save / Don't save prompt). */
  async function handleSave() {
    const validationErrors = validate();
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length) return false;

    setIsSaving(true);
    try {
      clearUserListCache(); // names/roles in the list may change
      await updateProfile(id, {
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        dob: form.dob || null,
        spiritualName: form.spiritualName.trim() || null,
        gurudevName: form.gurudevName === "Other" ? form.gurudevOther.trim() : form.gurudevName || null,
        dikshaStage: form.dikshaStage || null,
        initiationDate: form.initiationDateMode === "full" ? form.initiationDate || null : null,
        initiationYear: form.initiationDateMode === "year" ? form.initiationYear || null : null,
        sex: form.sex || null,
        city: form.city.trim(),
        centre: form.centre.trim(),
        mentor: form.mentor,
        mentorOther: form.mentor.includes("Other") ? form.mentorOther.trim() : "",
        phone: form.mobileNumber.trim(),
      });
      addToast("Profile updated successfully.");
      setIsEditing(false);
      load();
      return true;
    } catch (err) {
      addToast(friendlyErrorMessage(err, t), "error");
      return false;
    } finally {
      setIsSaving(false);
    }
  }
  function discardEdits() {
    setForm(buildFormFromProfile(user?.profile ?? null));
    setErrors({});
    setIsEditing(false);
  }

  // Unsaved changes: the form differs from the saved profile.
  const isDirty = isEditing && JSON.stringify(form) !== JSON.stringify(buildFormFromProfile(user?.profile ?? null));
  const { dialog: unsavedDialog } = useUnsavedChangesGuard({ isDirty, onSave: handleSave, onDiscard: discardEdits });


  async function handleSendPasswordReset() {
    setIsSendingReset(true);
    try {
      await requestPasswordReset(user.email);
      addToast("Password reset email sent successfully.");
    } catch (err) {
      addToast(friendlyErrorMessage(err, t), "error");
    } finally {
      setIsSendingReset(false);
    }
  }

  async function handleRoleChange() {
    setIsSavingRole(true);
    try {
      await setUserRole(id, roleDraft);
      addToast(t("admin.accessUpdated", { role: t(`roles.${roleDraft}`) }));
      setIsRoleConfirmOpen(false);
      setRoleDraft(null);
      load();
    } catch (err) {
      const refused = err?.message === "ROLE_NOT_CHANGED" || err?.code === "23514";
      addToast(refused ? t("admin.accessFailed") : friendlyErrorMessage(err, t), "error");
      setIsRoleConfirmOpen(false);
    } finally {
      setIsSavingRole(false);
    }
  }

  async function handleDelete() {
    setIsDeleting(true);
    try {
      await deleteUserAccount(id);
      addToast("User deleted successfully.");
      navigate("/admin/users");
    } catch (err) {
      addToast(friendlyErrorMessage(err, t), "error");
      setIsDeleting(false);
      setIsDeleteOpen(false);
    }
  }

  if (isLoading) return <LoadingState fullHeight label="Loading user…" />;

  if (loadError || !user) {
    return (
      <div className="flex flex-col gap-4">
        <Link to="/admin/users" className="inline-flex items-center gap-1.5 text-sm font-medium text-brown-500 hover:text-maroon-600">
          <ArrowLeft className="h-4 w-4" /> Back to User Management
        </Link>
        <Card className="text-center">
          <p className="text-sm font-medium text-clay-600">{loadError ?? "This user could not be found."}</p>
        </Card>
      </div>
    );
  }

  const verified = Boolean(user.emailConfirmedAt);

  return (
    <div className="flex flex-col gap-6">
      {unsavedDialog}
      <Link to="/admin/users" className="inline-flex items-center gap-1.5 text-sm font-medium text-brown-500 hover:text-maroon-600">
        <ArrowLeft className="h-4 w-4" /> Back to User Management
      </Link>

      <PageHeader title={user.email} subtitle={`${t("admin.accessRole")}: ${t(`roles.${user.profile?.role ?? "devotee"}`)}`} />

      <Card>
        <div className="mb-4 flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-saffron-100 text-maroon-600">
            <Fingerprint className="h-[18px] w-[18px]" />
          </span>
          <h2 className="font-display text-lg font-semibold text-maroon-600">Authentication Information</h2>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="User ID" value={user.id} disabled />
          <Input label="Email" value={user.email} disabled />
          <div>
            <label className="mb-1.5 block text-sm font-medium text-brown-700">Email Status</label>
            <span
              className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2.5 text-sm font-medium ${
                verified ? "border-sage-300 bg-sage-50 text-sage-600" : "border-clay-300 bg-clay-100 text-clay-600"
              }`}
            >
              {verified ? <ShieldCheck className="h-4 w-4" /> : <ShieldAlert className="h-4 w-4" />}
              {verified ? "Verified" : "Unverified"}
            </span>
          </div>
          <Input label="Auth Provider" value={user.provider} disabled className="capitalize" />
          <Input label="Created" value={formatDateTime(user.createdAt) ?? "—"} disabled />
          <Input label="Last Login" value={user.lastSignInAt ? formatDateTime(user.lastSignInAt) : "Never logged in"} disabled />
          <Input label="Account Status" value={user.banned ? "Suspended" : "Active"} disabled />
        </div>
      </Card>

      <Card>
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-saffron-100 text-maroon-600">
              <Pencil className="h-[18px] w-[18px]" />
            </span>
            <h2 className="font-display text-lg font-semibold text-maroon-600">Profile Information</h2>
          </div>
          {user.profile &&
            !isReadOnlyAdmin &&
            (!isEditing ? (
              <Button variant="ghost" size="sm" icon={Pencil} onClick={() => setIsEditing(true)}>
                Edit Profile
              </Button>
            ) : (
              <div className="flex gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  icon={X}
                  onClick={() => {
                    setForm(buildFormFromProfile(user.profile));
                    setErrors({});
                    setIsEditing(false);
                  }}
                >
                  Cancel
                </Button>
                <Button variant="primary" size="sm" icon={Save} isLoading={isSaving} onClick={handleSave}>
                  Save
                </Button>
              </div>
            ))}
        </div>

        {!user.profile ? (
          <div className="flex items-center gap-3 rounded-xl border-2 border-dashed border-clay-300 bg-clay-100/40 px-4 py-6">
            <TriangleAlert className="h-6 w-6 shrink-0 text-clay-600" />
            <div>
              <p className="font-medium text-clay-600">⚠ Profile Missing</p>
              <p className="mt-1 text-sm text-brown-600">
                This Auth account has no matching <code>profiles</code> row. It will be recovered automatically from
                this account's own signup data the next time this user successfully logs in — nothing to do here.
              </p>
            </div>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <div data-error={Boolean(errors.firstName)}>
              <FormInput label="First Name" name="firstName" value={form.firstName} onChange={handleChange} error={errors.firstName} disabled={!isEditing} />
            </div>
            <div data-error={Boolean(errors.lastName)}>
              <FormInput label="Last Name" name="lastName" value={form.lastName} onChange={handleChange} error={errors.lastName} disabled={!isEditing} />
            </div>
            <DobInput label="Date of Birth" name="dob" value={form.dob} onChange={handleChange} disabled={!isEditing} invalidMessage="Please enter a valid date as DD/MM/YYYY." />
            <FormInput label="Spiritual Name" name="spiritualName" value={form.spiritualName} onChange={handleChange} disabled={!isEditing} />
            {isEditing ? (
              <GenderSelector label="Sex" value={form.sex} onChange={(v) => setField("sex", v)} />
            ) : (
              <Input label="Sex" value={form.sex} disabled />
            )}
            <FormSelect
              label="Srila Gurudev Name"
              name="gurudevName"
              placeholder="Select Srila Gurudev's name"
              options={GURUDEV_OPTIONS}
              value={form.gurudevName}
              onChange={handleChange}
              disabled={!isEditing}
            />
            {form.gurudevName === "Other" && (
              <div data-error={Boolean(errors.gurudevOther)}>
                <FormInput
                  label="Gurudev Name (Other)"
                  name="gurudevOther"
                  value={form.gurudevOther}
                  onChange={handleChange}
                  error={errors.gurudevOther}
                  disabled={!isEditing}
                />
              </div>
            )}
            <FormSelect
              label="Diksha Stage"
              name="dikshaStage"
              placeholder="Select Diksha stage"
              options={INITIATION_STAGES}
              value={form.dikshaStage}
              onChange={handleChange}
              disabled={!isEditing}
            />
            <FormInput
              label="Initiation Date"
              type={form.initiationDateMode === "full" ? "date" : "text"}
              name={form.initiationDateMode === "full" ? "initiationDate" : "initiationYear"}
              value={form.initiationDateMode === "full" ? form.initiationDate : form.initiationYear}
              onChange={handleChange}
              disabled={!isEditing}
            />
            <FormInput label="City" name="city" value={form.city} onChange={handleChange} disabled={!isEditing} />
            <FormInput label="Centre / Temple" name="centre" value={form.centre} onChange={handleChange} disabled={!isEditing} />
            <div data-error={Boolean(errors.mobileNumber)}>
              <FormInput
                label="Mobile Number"
                name="mobileNumber"
                value={form.mobileNumber}
                onChange={handleChange}
                error={errors.mobileNumber}
                disabled={!isEditing}
              />
            </div>
            <div className="sm:col-span-2">
              {isEditing ? (
                <>
                  <label className="mb-2 block text-sm font-medium text-brown-700">Mentor(s)</label>
                  <CheckboxGroup
                    name="mentor"
                    options={MENTOR_OPTIONS}
                    values={form.mentor}
                    onChange={(v) => setField("mentor", v)}
                    otherValue="Other"
                    otherText={form.mentorOther}
                    onOtherTextChange={(v) => setField("mentorOther", v)}
                    otherLabel="Please specify the mentor's name"
                    otherPlaceholder="Write the name"
                  />
                  {errors.mentorOther && <p className="mt-2 text-xs text-clay-600">{errors.mentorOther}</p>}
                </>
              ) : (
                <Input label="Mentor(s)" value={formatMentorNames(form.mentor, form.mentorOther)} disabled />
              )}
            </div>
          </div>
        )}
      </Card>

      {isSuperAdmin && user.profile && (
        <Card>
          <div className="mb-2 flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-saffron-100 text-maroon-600">
              <UserCog className="h-[18px] w-[18px]" />
            </span>
            <h2 className="font-display text-lg font-semibold text-maroon-600">{t("admin.accessTitle")}</h2>
          </div>
          <p className="text-xs text-brown-500">{t("admin.accessNote")}</p>
          {user.profile.role === "mentor" ? (
            <p className="mt-4 text-sm text-brown-700">{t("admin.accessMentor")}</p>
          ) : user.id === me?.id ? (
            <p className="mt-4 text-sm text-brown-700">{t("admin.accessSelf")}</p>
          ) : (
            <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="sm:w-80">
                <Select
                  name="accessRole"
                  label={t("admin.accessRole")}
                  value={roleDraft ?? user.profile.role ?? "devotee"}
                  onChange={(e) => setRoleDraft(e.target.value === (user.profile.role ?? "devotee") ? null : e.target.value)}
                >
                  {ASSIGNABLE_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {t(r === "devotee" ? "admin.accessDevoteeDesc" : r === "sub_admin" ? "admin.accessSubAdminDesc" : "admin.accessSuperAdminDesc")}
                    </option>
                  ))}
                </Select>
              </div>
              <Button variant="outline" disabled={!roleDraft} onClick={() => setIsRoleConfirmOpen(true)}>
                {t("admin.accessSave")}
              </Button>
            </div>
          )}
        </Card>
      )}

      {!isReadOnlyAdmin && (
      <>
      {/* ---------- Account Management ---------- */}
      <Card className="mt-6">
        <h3 className="font-display text-lg font-semibold text-maroon-600">{t("admin.acctTitle")}</h3>
        <p className="mt-1 text-xs text-brown-500">{t("admin.acctNote")}</p>

        <div className="mt-4 rounded-xl border border-brown-900/5 bg-beige-100 px-4 py-3">
          <p className="text-xs uppercase tracking-wide text-brown-500">{t("admin.acctCurrentEmail")}</p>
          <p className="mt-0.5 break-all text-sm font-medium text-brown-900">{user.email}</p>
        </div>

        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <div>
            <FormInput
              label={t("admin.acctNewEmail")}
              type="email"
              name="acctEmail"
              autoComplete="off"
              value={acct.email}
              onChange={(e) => setAcct((a) => ({ ...a, email: e.target.value }))}
              error={acctErr.email}
            />
            <Button variant="ghost" className="mt-3" onClick={askEmail} disabled={acctBusy || !acct.email.trim()}>
              {t("admin.acctChangeEmail")}
            </Button>
          </div>

          <div>
            <FormInput
              label={t("admin.acctNewPassword")}
              type="password"
              name="acctPassword"
              autoComplete="new-password"
              value={acct.password}
              onChange={(e) => setAcct((a) => ({ ...a, password: e.target.value }))}
              error={acctErr.password}
            />
            <div className="mt-3">
              <FormInput
                label={t("admin.acctConfirmPassword")}
                type="password"
                name="acctConfirm"
                autoComplete="new-password"
                value={acct.confirm}
                onChange={(e) => setAcct((a) => ({ ...a, confirm: e.target.value }))}
                error={acctErr.confirm}
              />
            </div>
            <Button variant="ghost" className="mt-3" onClick={askPassword} disabled={acctBusy || !acct.password}>
              {t("admin.acctChangePassword")}
            </Button>
          </div>
        </div>
      </Card>

      <Card>
        <div className="mb-2 flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-saffron-100 text-maroon-600">
            <KeyRound className="h-[18px] w-[18px]" />
          </span>
          <h2 className="font-display text-lg font-semibold text-maroon-600">Account Actions</h2>
        </div>
        <div className="flex flex-col divide-y divide-brown-900/5">
          <div className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-medium text-brown-800">Update Password</p>
              <p className="text-xs text-brown-500">Sends a password-reset email to {user.email} via Supabase Auth.</p>
            </div>
            <Button variant="outline" size="sm" isLoading={isSendingReset} onClick={handleSendPasswordReset}>
              Send Reset Email
            </Button>
          </div>
          <div className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-medium text-clay-600">Delete User</p>
              <p className="text-xs text-brown-500">Permanently removes this Auth account and all associated data.</p>
            </div>
            <Button
              variant="outline"
              size="sm"
              icon={Trash2}
              className="!border-clay-400 !text-clay-600 hover:!bg-clay-100"
              onClick={() => setIsDeleteOpen(true)}
            >
              Delete User
            </Button>
          </div>
        </div>
      </Card>
      </>
      )}

      <Modal isOpen={isRoleConfirmOpen} onClose={() => setIsRoleConfirmOpen(false)} title={t("admin.accessConfirm")} size="sm">
        <p className="text-sm text-brown-600">
          {t("admin.accessConfirmBody", { email: user.email, role: roleDraft ? t(`roles.${roleDraft}`) : "" })}
        </p>
        <div className="mt-6 flex justify-end gap-3">
          <Button variant="ghost" onClick={() => setIsRoleConfirmOpen(false)} disabled={isSavingRole}>
            {t("common.cancel")}
          </Button>
          <Button variant="primary" isLoading={isSavingRole} onClick={handleRoleChange}>
            {t("admin.accessSave")}
          </Button>
        </div>
      </Modal>

      <Modal
        isOpen={Boolean(confirmKind)}
        onClose={() => setConfirmKind(null)}
        title={confirmKind === "email" ? t("admin.acctEmailConfirm") : t("admin.acctPwConfirm")}
        size="sm"
      >
        <p className="text-sm text-brown-600">
          {confirmKind === "email" ? t("admin.acctEmailConfirmBody") : t("admin.acctPwConfirmBody")}
        </p>
        {confirmKind === "email" && (
          <p className="mt-3 break-all text-sm text-brown-700">
            <span className="text-brown-500">{user.email}</span> → <span className="font-medium text-brown-900">{acct.email.trim().toLowerCase()}</span>
          </p>
        )}
        <div className="mt-6 flex justify-end gap-3">
          <Button variant="ghost" onClick={() => setConfirmKind(null)} disabled={acctBusy}>Cancel</Button>
          <Button variant="primary" isLoading={acctBusy} onClick={runCredentialChange}>
            {confirmKind === "email" ? t("admin.acctChangeEmail") : t("admin.acctChangePassword")}
          </Button>
        </div>
      </Modal>

      <Modal isOpen={isDeleteOpen} onClose={() => setIsDeleteOpen(false)} title="Delete this user?" size="sm">
        <p className="text-sm text-brown-700">
          This will permanently delete <span className="font-medium text-brown-900">{user.email}</span>'s Supabase
          Auth account, their profile, and their submitted Sadhana records. This cannot be undone.
        </p>
        <div className="mt-6 flex justify-end gap-3">
          <Button variant="ghost" onClick={() => setIsDeleteOpen(false)} disabled={isDeleting}>
            Cancel
          </Button>
          <Button
            variant="primary"
            className="!bg-clay-600 hover:!bg-clay-600/90"
            isLoading={isDeleting}
            onClick={handleDelete}
          >
            Delete User
          </Button>
        </div>
      </Modal>
    </div>
  );
}
