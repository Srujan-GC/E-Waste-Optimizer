export type ToastTone = "success" | "info" | "error";

export type ToastPayload = {
  id: number;
  message: string;
  tone: ToastTone;
};

export const TOAST_EVENT = "ecoward-toast";

export function showToast(message: string, tone: ToastTone = "success"): void {
  window.dispatchEvent(
    new CustomEvent<ToastPayload>(TOAST_EVENT, {
      detail: {
        id: Date.now() + Math.floor(Math.random() * 1000),
        message,
        tone,
      },
    })
  );
}
