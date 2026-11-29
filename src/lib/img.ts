// Responsive images: every photo in /img/ exists in two sizes (<name>-sm.webp 640 px, <name>.webp up to 1600 px).
// The browser picks the smallest one that fits the screen.
export const small = (u: string) => (u.startsWith('/img/') && u.endsWith('.webp') ? u.replace(/\.webp$/, '-sm.webp') : u);
export const srcset = (u: string) => (u.startsWith('/img/') && u.endsWith('.webp') ? `${small(u)} 640w, ${u} 1600w` : undefined);
