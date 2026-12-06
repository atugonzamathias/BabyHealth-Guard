"use client";

import Swal, { type SweetAlertIcon, type SweetAlertOptions } from "sweetalert2";

/**
 * Tokenized SweetAlert2 presets bound to BabyHealth Guard's CSS design tokens.
 * Styles live in globals.css under `.bh-swal-*` so light/dark themes and the
 * 3-color palette stay synchronized across every modal and toast.
 */
const baseModal = Swal.mixin({
  buttonsStyling: false,
  reverseButtons: true,
  focusConfirm: true,
  customClass: {
    container: "bh-swal-container",
    popup: "bh-swal-popup",
    title: "bh-swal-title",
    htmlContainer: "bh-swal-html",
    actions: "bh-swal-actions",
    confirmButton: "bh-swal-confirm",
    cancelButton: "bh-swal-cancel",
    denyButton: "bh-swal-cancel",
    input: "bh-swal-input",
    validationMessage: "bh-swal-validation",
  },
  showClass: {
    popup: "bh-swal-in",
  },
  hideClass: {
    popup: "bh-swal-out",
  },
});

const baseToast = Swal.mixin({
  toast: true,
  position: "top-end",
  showConfirmButton: false,
  timer: 3600,
  timerProgressBar: true,
  customClass: {
    popup: "bh-swal-toast",
    title: "bh-swal-toast-title",
    htmlContainer: "bh-swal-toast-html",
    timerProgressBar: "bh-swal-progress",
  },
  didOpen: (toast) => {
    toast.onmouseenter = Swal.stopTimer;
    toast.onmouseleave = Swal.resumeTimer;
  },
});

export function successMessage(message: string) {
  if (!message) return;
  void baseToast.fire({
    icon: "success",
    title: "Saved",
    text: message,
  });
}

export function swalToast(
  message: string,
  options?: { title?: string; icon?: SweetAlertIcon },
) {
  if (!message) return;
  void baseToast.fire({
    icon: options?.icon ?? "success",
    title: options?.title ?? "Notification",
    text: message,
  });
}

export function swalError(message: string, title = "Action could not be completed") {
  return baseModal.fire({
    icon: "error",
    title,
    text: message,
    confirmButtonText: "Dismiss",
  });
}

export async function swalConfirm(options: {
  title: string;
  text: string;
  confirmText?: string;
  cancelText?: string;
  tone?: "primary" | "destructive";
  icon?: SweetAlertIcon;
}): Promise<boolean> {
  const result = await baseModal.fire({
    icon: options.icon ?? (options.tone === "destructive" ? "warning" : "question"),
    title: options.title,
    text: options.text,
    showCancelButton: true,
    confirmButtonText: options.confirmText ?? "Confirm",
    cancelButtonText: options.cancelText ?? "Cancel",
    customClass: {
      container: "bh-swal-container",
      popup: "bh-swal-popup",
      title: "bh-swal-title",
      htmlContainer: "bh-swal-html",
      actions: "bh-swal-actions",
      confirmButton:
        options.tone === "destructive" ? "bh-swal-confirm-danger" : "bh-swal-confirm",
      cancelButton: "bh-swal-cancel",
    },
  });
  return result.isConfirmed;
}

export async function swalPrompt(options: {
  title: string;
  text?: string;
  inputLabel?: string;
  placeholder?: string;
  confirmText?: string;
  requiredMessage?: string;
}): Promise<string | null> {
  const result = await baseModal.fire({
    title: options.title,
    text: options.text,
    input: "textarea",
    inputLabel: options.inputLabel,
    inputPlaceholder: options.placeholder ?? "Enter notes…",
    showCancelButton: true,
    confirmButtonText: options.confirmText ?? "Save",
    cancelButtonText: "Cancel",
    inputValidator: (value) => {
      if (!value || !value.trim()) {
        return options.requiredMessage ?? "Please enter a value before continuing.";
      }
      return undefined;
    },
  } satisfies SweetAlertOptions);

  if (!result.isConfirmed || typeof result.value !== "string") return null;
  return result.value.trim();
}
