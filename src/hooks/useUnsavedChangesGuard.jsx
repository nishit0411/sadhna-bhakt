import { useCallback, useEffect, useRef, useState } from "react";
import Modal from "../components/ui/Modal";
import Button from "../components/ui/Button";
import { useTranslation } from "../i18n/LanguageContext";

/**
 * Asks "Save / Don't save / Keep editing" before an edit with unsaved
 * changes is left:
 *  - clicking any in-app link (sidebar, tables, header, …);
 *  - closing or reloading the tab (the browser's own "Leave site?" prompt).
 *
 * `onSave()` must resolve to true when the save succeeded (validation errors
 * keep the user on the form). `onDiscard()` resets the form.
 * Render the returned `dialog` somewhere in the page.
 */
export function useUnsavedChangesGuard({ isDirty, onSave, onDiscard }) {
  const { t } = useTranslation();
  const [pendingHref, setPendingHref] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const dirtyRef = useRef(isDirty);
  useEffect(() => {
    dirtyRef.current = isDirty;
  }, [isDirty]);

  // Tab close / reload / typing another URL.
  useEffect(() => {
    if (!isDirty) return undefined;
    const onBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = ""; // required by some browsers to show the prompt
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [isDirty]);

  // In-app links (HashRouter: href="#/…"). Captured before React Router sees the click.
  useEffect(() => {
    const onClick = (e) => {
      if (!dirtyRef.current || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
      const link = e.target.closest?.("a[href]");
      if (!link || link.target === "_blank") return;
      const href = link.getAttribute("href");
      if (!href || !href.startsWith("#/") || href === window.location.hash) return;
      e.preventDefault();
      e.stopPropagation();
      setPendingHref(href);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  const go = useCallback((href) => {
    setPendingHref(null);
    window.location.hash = href.slice(1);
  }, []);

  const handleSave = useCallback(async () => {
    const href = pendingHref;
    setIsSaving(true);
    try {
      const ok = await onSave();
      if (ok) go(href);
      else setPendingHref(null); // stay on the form to fix errors
    } finally {
      setIsSaving(false);
    }
  }, [pendingHref, onSave, go]);

  const handleDiscard = useCallback(() => {
    const href = pendingHref;
    onDiscard?.();
    dirtyRef.current = false;
    go(href);
  }, [pendingHref, onDiscard, go]);

  const dialog = (
    <Modal
      isOpen={Boolean(pendingHref)}
      onClose={() => setPendingHref(null)}
      title={t("unsaved.title")}
      size="sm"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={() => setPendingHref(null)} disabled={isSaving}>
            {t("unsaved.keepEditing")}
          </Button>
          <Button variant="outline" onClick={handleDiscard} disabled={isSaving}>
            {t("unsaved.dontSave")}
          </Button>
          <Button onClick={handleSave} disabled={isSaving}>
            {isSaving ? t("common.loading") : t("unsaved.save")}
          </Button>
        </div>
      }
    >
      <p className="text-sm text-brown-700">{t("unsaved.body")}</p>
    </Modal>
  );

  return { dialog };
}
