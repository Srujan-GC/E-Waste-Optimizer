import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { TOAST_EVENT, type ToastPayload } from "@/lib/toast";

export default function ToastHost() {
  const [toasts, setToasts] = useState<ToastPayload[]>([]);

  useEffect(() => {
    const onToast = (e: Event) => {
      const detail = (e as CustomEvent<ToastPayload>).detail;
      if (!detail) return;
      setToasts((prev) => [...prev.slice(-2), detail]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== detail.id));
      }, 3600);
    };

    window.addEventListener(TOAST_EVENT, onToast);
    return () => window.removeEventListener(TOAST_EVENT, onToast);
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div className="toast-stack" role="region" aria-label="Notifications" aria-live="polite">
      {toasts.map((toast) => (
        <div key={toast.id} className={`toast-item toast-${toast.tone}`}>
          <span className="toast-icon" aria-hidden="true">
            {toast.tone === "error" ? (
              <AlertCircle size={17} />
            ) : toast.tone === "info" ? (
              <Info size={17} />
            ) : (
              <CheckCircle2 size={17} />
            )}
          </span>
          <span className="toast-msg">{toast.message}</span>
          <button
            type="button"
            className="toast-close"
            aria-label="Dismiss notification"
            onClick={() => setToasts((prev) => prev.filter((item) => item.id !== toast.id))}
          >
            <X size={15} />
          </button>
        </div>
      ))}
    </div>
  );
}
