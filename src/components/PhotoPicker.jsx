import { useEffect, useRef, useState } from "react";
import { Camera, Image as ImageIcon, RefreshCw } from "lucide-react";
import Modal from "./ui/Modal";
import Button from "./ui/Button";
import { useTranslation } from "../i18n/LanguageContext";

/**
 * Profile-photo source chooser: "Take a selfie" or "Choose from gallery".
 *
 *  - Gallery: the normal file picker (phones show Photos / Files).
 *  - Selfie: a live front-camera preview with a capture button (laptops,
 *    tablets and phones that allow camera access in the browser). If the
 *    camera can't be opened (no camera, permission denied, older browser)
 *    it falls back to the phone's own camera via <input capture="user">.
 *
 * `onFile(file)` receives the chosen/captured image; resizing happens later
 * in avatarService.prepareAvatar. Controlled by `isOpen` / `onClose`.
 */
export default function PhotoPicker({ isOpen, onClose, onFile }) {
  const { t } = useTranslation();
  const galleryRef = useRef(null);
  const nativeCameraRef = useRef(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [mode, setMode] = useState("choose"); // choose | camera
  const [cameraError, setCameraError] = useState(false);

  function stopCamera() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }

  function close() {
    stopCamera();
    setMode("choose");
    setCameraError(false);
    onClose();
  }

  // Always release the camera when the picker goes away.
  useEffect(() => () => stopCamera(), []);

  async function openCamera() {
    if (!navigator.mediaDevices?.getUserMedia) {
      nativeCameraRef.current?.click();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 1080 }, height: { ideal: 1080 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraError(false);
      setMode("camera");
      // video element mounts on the next render
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      setCameraError(true);
      nativeCameraRef.current?.click(); // phone camera app as fallback
    }
  }

  function capture() {
    const video = videoRef.current;
    if (!video?.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    // The preview is shown mirrored (like a mirror); the saved photo is the camera's true image.
    ctx.drawImage(video, 0, 0);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `selfie-${Date.now()}.jpg`, { type: "image/jpeg" });
        close();
        onFile(file);
      },
      "image/jpeg",
      0.92,
    );
  }

  function handleInput(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    close();
    onFile(file);
  }

  return (
    <>
      <input ref={galleryRef} type="file" accept="image/*" className="hidden" onChange={handleInput} />
      <input ref={nativeCameraRef} type="file" accept="image/*" capture="user" className="hidden" onChange={handleInput} />

      <Modal isOpen={isOpen} onClose={close} title={mode === "camera" ? t("photo.takeSelfie") : t("photo.title")} size="sm">
        {mode === "choose" ? (
          <div className="flex flex-col gap-3">
            <button
              type="button"
              onClick={openCamera}
              className="flex items-center gap-3 rounded-2xl border border-brown-900/10 bg-white px-4 py-3.5 text-left hover:border-saffron-400 hover:bg-cream-100"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-saffron-100 text-maroon-600">
                <Camera className="h-5 w-5" aria-hidden="true" />
              </span>
              <span>
                <span className="block text-sm font-medium text-brown-900">{t("photo.takeSelfie")}</span>
                <span className="block text-xs text-brown-500">{t("photo.takeSelfieDesc")}</span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => galleryRef.current?.click()}
              className="flex items-center gap-3 rounded-2xl border border-brown-900/10 bg-white px-4 py-3.5 text-left hover:border-saffron-400 hover:bg-cream-100"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-saffron-100 text-maroon-600">
                <ImageIcon className="h-5 w-5" aria-hidden="true" />
              </span>
              <span>
                <span className="block text-sm font-medium text-brown-900">{t("photo.gallery")}</span>
                <span className="block text-xs text-brown-500">{t("photo.galleryDesc")}</span>
              </span>
            </button>
            {cameraError && <p className="text-xs text-clay-600">{t("photo.cameraBlocked")}</p>}
          </div>
        ) : (
          <div className="flex flex-col items-center gap-4">
            <div className="relative aspect-square w-full max-w-xs overflow-hidden rounded-full bg-brown-900">
              <video ref={videoRef} playsInline muted className="h-full w-full -scale-x-100 object-cover" />
            </div>
            <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-center">
              <Button
                variant="ghost"
                icon={RefreshCw}
                onClick={() => {
                  stopCamera();
                  setMode("choose");
                }}
              >
                {t("photo.back")}
              </Button>
              <Button icon={Camera} onClick={capture}>
                {t("photo.capture")}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
