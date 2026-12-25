/** Pindahkan fokus ke tombol lanjutan tanpa menggulir halaman menjauh dari papan. */
export const focusQuietly = (element: HTMLElement | null) => element?.focus({ preventScroll: true });
