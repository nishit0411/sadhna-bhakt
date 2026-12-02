import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { User, Sparkles, Heart, MapPin, Landmark, Phone, Mail, ArrowRight, Cake, Camera } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { useTranslation } from "../i18n/LanguageContext";
import { friendlyErrorMessage } from "../utils/friendlyError";
import { getActiveMentors } from "../services/mentorService";
import { MENTOR_OPTIONS } from "../data/mentorList";
import Logo from "../components/layout/Logo";
import LanguageSwitcher from "../components/layout/LanguageSwitcher";
import DeveloperCredit from "../components/layout/DeveloperCredit";
import Card from "../components/ui/Card";
import Button from "../components/ui/Button";
import ProgressBar from "../components/ui/ProgressBar";
import FormSection from "../components/FormSection";
import FormInput from "../components/FormInput";
import CityInput from "../components/CityInput";
import PhotoPicker from "../components/PhotoPicker";
import { prepareAvatar, savePendingAvatar } from "../services/avatarService";
import FormSelect from "../components/FormSelect";
import GenderSelector from "../components/GenderSelector";
import CheckboxGroup from "../components/sadhana/CheckboxGroup";

export const INITIATION_STAGES = ["Initial", "Harinaam", "Gopal Mantra", "Diksha"];

export const GURUDEV_OPTIONS = [
  "Srila Bhaktivedanta Narayana Gosvami Maharaja",
  "Srila Bhaktivedanta Sridhar Goswami Maharaja",
  "Other",
];

const INITIAL_FORM = {
  firstName: "",
  lastName: "",
  dob: "",
  spiritualName: "",
  gurudevName: "",
  dikshaStage: "",
  initiationDateMode: "full",
  initiationDate: "",
  initiationYear: "",
  sex: "",
  city: "",
  centre: "",
  gurudevOther: "",
  mentor: [],
  mentorOther: "",
  mobileNumber: "",
  email: "",
};

const CURRENT_YEAR = new Date().getFullYear();
export const YEAR_PATTERN = /^(19|20)\d{2}$/;

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PHONE_PATTERN = /^\d{7,12}$/;

export default function Register() {
  const navigate = useNavigate();
  const { register, endSessionAfterRegistration } = useAuth();
  const { addToast } = useToast();
  const { t } = useTranslation();
  const [form, setForm] = useState(INITIAL_FORM);
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pendingEmail, setPendingEmail] = useState(null);
  // Optional profile photo: resized preview now, uploaded at first sign-in.
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState(null);
  const [isPhotoPickerOpen, setIsPhotoPickerOpen] = useState(false);

  async function handlePhotoChosen(file) {
    try {
      const blob = await prepareAvatar(file); // validates + 256px preview
      if (photoPreview) URL.revokeObjectURL(photoPreview);
      setPhotoPreview(URL.createObjectURL(blob));
      setPhotoFile(file);
    } catch (err) {
      const key = { type: "profile.photoErrType", size: "profile.photoErrSize", decode: "profile.photoErrDecode" }[err?.code];
      addToast(t(key ?? "profile.photoErrUpload"), "error");
    }
  }

  function removePhoto() {
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhotoPreview(null);
    setPhotoFile(null);
  }
  const [mentors, setMentors] = useState([]);

  useEffect(() => {
    getActiveMentors()
      .then(setMentors)
      .catch(() => {}); // Non-critical — the list falls back to MENTOR_OPTIONS alone.
  }, []);

  // Every name a devotee may pick: the established list in mentorList.js (the
  // same one Profile.jsx and the admin screen offer), plus any mentor an admin
  // has since created who isn't already in it. Merging rather than replacing is
  // what lets a name be offered here with no account behind it — only the names
  // get_active_mentors() returns have one, and selecting any name here writes
  // mentor_names text, never an account. "Other" stays last.
  const mentorOptions = [
    ...MENTOR_OPTIONS.filter((n) => n !== "Other"),
    ...mentors.map((m) => m.name).filter((n) => n && !MENTOR_OPTIONS.includes(n)),
    "Other",
  ];

  function setField(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: undefined }));
  }

  function handleChange(e) {
    setField(e.target.name, e.target.value);
  }

  function validate() {
    const next = {};
    if (!form.firstName.trim()) next.firstName = t("register.errFirstName");
    if (!form.lastName.trim()) next.lastName = t("register.errLastName");
    if (!form.dob) next.dob = t("register.errDob");
    if (!form.dikshaStage) next.dikshaStage = t("register.errDikshaStage");
    if (form.initiationDateMode === "year" && form.initiationYear && !YEAR_PATTERN.test(form.initiationYear)) {
      next.initiationYear = t("register.errInitiationYear");
    }
    if (!form.sex) next.sex = t("register.errSex");
    if (form.gurudevName === "Other" && !form.gurudevOther.trim()) next.gurudevOther = t("register.errGurudevOther");
    if (form.mentor.includes("Other") && !form.mentorOther.trim()) next.mentorOther = t("register.errMentorOther");
    if (!form.city.trim()) next.city = t("register.errCity");
    if (!form.centre.trim()) next.centre = t("register.errCentre");
    if (!form.mobileNumber.trim()) next.mobileNumber = t("register.errMobile");
    else if (!PHONE_PATTERN.test(form.mobileNumber.trim())) next.mobileNumber = t("register.errMobileInvalid");
    if (!form.email.trim()) next.email = t("register.errEmail");
    else if (!EMAIL_PATTERN.test(form.email.trim())) next.email = t("register.errEmailInvalid");
    return next;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const validationErrors = validate();
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length) {
      const firstErrorField = document.querySelector("[data-error='true']");
      firstErrorField?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }

    setIsSubmitting(true);
    try {
      const submission = {
        ...form,
        gurudevName: form.gurudevName === "Other" ? form.gurudevOther.trim() : form.gurudevName,
      };
      const result = await register(submission);
      if (photoFile) {
        // Kept on this device and uploaded automatically at first sign-in.
        await savePendingAvatar(form.email, photoFile).catch(() => {});
      }
      if (result?.pendingEmailConfirmation) {
        setPendingEmail(result.email);
      } else {
        await endSessionAfterRegistration();
        navigate("/login", { state: { registrationSuccess: true } });
      }
    } catch (err) {
      addToast(friendlyErrorMessage(err, t), "error");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (pendingEmail) {
    return (
      <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-cream-50 px-4 py-10">
        <div className="devotional-pattern pointer-events-none absolute inset-0 opacity-50" />
        <div className="relative w-full max-w-md text-center">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-saffron-100 text-3xl">📧</span>
          <h1 className="mt-5 font-display text-2xl font-semibold text-maroon-600 sm:text-3xl">{t("register.checkEmailTitle")}</h1>
          <p className="mt-2 text-brown-600">{t("register.checkEmailBody", { email: pendingEmail })}</p>
          <Button size="lg" icon={ArrowRight} className="mt-6 w-full" onClick={() => navigate("/login")}>
            {t("register.backToLogin")}
          </Button>

          <DeveloperCredit className="mt-8" />
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-cream-50 px-4 py-10 sm:py-14">
      <div className="devotional-pattern pointer-events-none absolute inset-0 opacity-40" />

      <div className="relative mx-auto max-w-3xl">
        <div className="mb-4 flex justify-end">
          <LanguageSwitcher />
        </div>
        <div className="mb-8 flex flex-col items-center text-center">
          <Logo />
          <p className="mt-5 text-sm text-saffron-600">{t("register.hareKrishna")}</p>
          <h1 className="mt-1 font-display text-3xl font-semibold text-maroon-600 sm:text-4xl">{t("register.title")}</h1>
          <p className="mt-2 max-w-md text-brown-600">{t("register.subtitle")}</p>
        </div>

        <Card className="mb-5 flex items-center justify-between gap-4" padded={false}>
          <div className="flex flex-1 items-center gap-4 px-5 py-4">
            <div className="flex-1">
              <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wide text-brown-500">
                <span>{t("register.stepLabel")}</span>
                <span>{t("register.stepCount")}</span>
              </div>
              <ProgressBar value={100} tone="saffron" className="mt-2" />
            </div>
          </div>
        </Card>

        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
          <FormSection icon={User} title={t("register.personalInfoTitle")} description={t("register.personalInfoDesc")}>
            <div className="flex items-center gap-4 sm:col-span-2">
              <button
                type="button"
                onClick={() => setIsPhotoPickerOpen(true)}
                aria-label={photoPreview ? t("photo.change") : t("photo.add")}
                className="relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-dashed border-maroon-200 bg-cream-100 text-maroon-400 hover:border-saffron-400 focus:outline-none focus:ring-2 focus:ring-saffron-300"
              >
                {photoPreview ? (
                  <img src={photoPreview} alt="" className="h-full w-full object-cover" />
                ) : (
                  <Camera className="h-7 w-7" aria-hidden="true" />
                )}
              </button>
              <div className="flex flex-col items-start gap-1">
                <p className="text-sm font-medium text-brown-700">{t("photo.optional")}</p>
                <div className="flex gap-3">
                  <button type="button" onClick={() => setIsPhotoPickerOpen(true)} className="text-sm font-medium text-maroon-600 hover:underline">
                    {photoPreview ? t("photo.change") : t("photo.add")}
                  </button>
                  {photoPreview && (
                    <button type="button" onClick={removePhoto} className="text-sm text-brown-500 hover:text-clay-600">
                      {t("photo.remove")}
                    </button>
                  )}
                </div>
                {photoPreview && <p className="text-xs text-brown-500">{t("photo.pendingNote")}</p>}
              </div>
              <PhotoPicker isOpen={isPhotoPickerOpen} onClose={() => setIsPhotoPickerOpen(false)} onFile={handlePhotoChosen} />
            </div>
            <div data-error={Boolean(errors.firstName)}>
              <FormInput
                label={t("register.firstName")}
                required
                name="firstName"
                icon={User}
                placeholder={t("register.firstNamePlaceholder")}
                value={form.firstName}
                onChange={handleChange}
                error={errors.firstName}
              />
            </div>
            <div data-error={Boolean(errors.lastName)}>
              <FormInput
                label={t("register.lastName")}
                required
                name="lastName"
                placeholder={t("register.lastNamePlaceholder")}
                value={form.lastName}
                onChange={handleChange}
                error={errors.lastName}
              />
            </div>
            <div data-error={Boolean(errors.dob)}>
              <FormInput
                label={t("register.dob")}
                required
                type="date"
                name="dob"
                icon={Cake}
                value={form.dob}
                onChange={handleChange}
                error={errors.dob}
                helperText={t("register.dobHelper")}
              />
            </div>
            <FormInput
              label={t("register.spiritualName")}
              name="spiritualName"
              placeholder={t("register.spiritualNamePlaceholder")}
              helperText={t("register.spiritualNameHelper")}
              value={form.spiritualName}
              onChange={handleChange}
            />
            <div data-error={Boolean(errors.sex)}>
              <GenderSelector
                label={t("register.sex")}
                required
                value={form.sex}
                onChange={(v) => setField("sex", v)}
                error={errors.sex}
                maleLabel={t("register.male")}
                femaleLabel={t("register.female")}
              />
            </div>
          </FormSection>

          <FormSection icon={Sparkles} title={t("register.spiritualInfoTitle")} description={t("register.spiritualInfoDesc")}>
            <FormSelect
              label={t("register.gurudevName")}
              name="gurudevName"
              placeholder={t("register.gurudevNamePlaceholder")}
              options={GURUDEV_OPTIONS}
              value={form.gurudevName}
              onChange={handleChange}
            />
            {form.gurudevName === "Other" && (
              <div data-error={Boolean(errors.gurudevOther)}>
                <FormInput
                  label={t("register.gurudevOtherLabel")}
                  required
                  name="gurudevOther"
                  placeholder={t("register.gurudevOtherPlaceholder")}
                  value={form.gurudevOther}
                  onChange={handleChange}
                  error={errors.gurudevOther}
                />
              </div>
            )}
            <div className="sm:col-span-2" data-error={Boolean(errors.mentorOther)}>
              <label className="mb-2 block text-sm font-medium text-brown-700">{t("register.mentorName")}</label>
              <CheckboxGroup
                name="mentor"
                options={mentorOptions}
                values={form.mentor}
                onChange={(v) => setField("mentor", v)}
                otherValue="Other"
                otherText={form.mentorOther}
                onOtherTextChange={(v) => setField("mentorOther", v)}
                otherLabel={t("register.mentorOtherLabel")}
                otherPlaceholder={t("register.mentorOtherPlaceholder")}
              />
              {errors.mentorOther && <p className="mt-2 text-xs text-clay-600">{errors.mentorOther}</p>}
            </div>
            <div data-error={Boolean(errors.dikshaStage)}>
              <FormSelect
                label={t("register.dikshaStage")}
                required
                name="dikshaStage"
                placeholder={t("register.dikshaStagePlaceholder")}
                options={INITIATION_STAGES}
                value={form.dikshaStage}
                onChange={handleChange}
                error={errors.dikshaStage}
              />
            </div>
            <div className="sm:col-span-2">
              <div className="mb-2 flex items-center justify-between">
                <label className="text-sm font-medium text-brown-700">{t("register.initiationDate")}</label>
                <div className="inline-flex rounded-full bg-cream-100 p-1 text-xs font-medium">
                  <button
                    type="button"
                    onClick={() => setField("initiationDateMode", "full")}
                    className={`rounded-full px-3 py-1 transition-colors ${
                      form.initiationDateMode === "full" ? "bg-maroon-500 text-cream-50" : "text-brown-600"
                    }`}
                  >
                    {t("register.fullDate")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setField("initiationDateMode", "year")}
                    className={`rounded-full px-3 py-1 transition-colors ${
                      form.initiationDateMode === "year" ? "bg-maroon-500 text-cream-50" : "text-brown-600"
                    }`}
                  >
                    {t("register.yearOnly")}
                  </button>
                </div>
              </div>
              {form.initiationDateMode === "full" ? (
                <FormInput
                  type="date"
                  name="initiationDate"
                  icon={Heart}
                  value={form.initiationDate}
                  onChange={handleChange}
                />
              ) : (
                <div data-error={Boolean(errors.initiationYear)}>
                  <FormInput
                    type="text"
                    inputMode="numeric"
                    name="initiationYear"
                    icon={Heart}
                    placeholder={`e.g. ${CURRENT_YEAR}`}
                    value={form.initiationYear}
                    onChange={handleChange}
                    error={errors.initiationYear}
                  />
                </div>
              )}
            </div>
          </FormSection>

          <FormSection icon={MapPin} title={t("register.locationContactTitle")} description={t("register.locationContactDesc")}>
            <div data-error={Boolean(errors.city)}>
              <CityInput
                onValueChange={(city) => setField("city", city)}
                label={t("register.city")}
                required
                name="city"
                icon={MapPin}
                placeholder={t("register.cityPlaceholder")}
                value={form.city}
                onChange={handleChange}
                error={errors.city}
              />
            </div>
            <div data-error={Boolean(errors.centre)}>
              <FormInput
                label={t("register.centre")}
                required
                name="centre"
                icon={Landmark}
                placeholder={t("register.centrePlaceholder")}
                value={form.centre}
                onChange={handleChange}
                error={errors.centre}
              />
            </div>
            <div data-error={Boolean(errors.mobileNumber)}>
              <FormInput
                label={t("register.mobileNumber")}
                required
                name="mobileNumber"
                icon={Phone}
                prefix="+91"
                inputMode="numeric"
                placeholder={t("register.mobileNumberPlaceholder")}
                value={form.mobileNumber}
                onChange={handleChange}
                error={errors.mobileNumber}
              />
            </div>
            <div className="sm:col-span-2" data-error={Boolean(errors.email)}>
              <FormInput
                label={t("register.emailAddress")}
                required
                type="email"
                name="email"
                autoComplete="username"
                icon={Mail}
                placeholder={t("register.emailAddressPlaceholder")}
                value={form.email}
                onChange={handleChange}
                error={errors.email}
              />
            </div>
          </FormSection>

          <div className="flex flex-col items-center gap-2 pb-4">
            <Button type="submit" size="lg" icon={ArrowRight} isLoading={isSubmitting} className="w-full sm:w-auto sm:px-10">
              {t("register.submitButton")}
            </Button>
            <p className="text-center text-xs text-brown-500">{t("register.submitNote")}</p>
          </div>
        </form>

        <DeveloperCredit className="mt-8 pb-2" />
      </div>
    </div>
  );
}
