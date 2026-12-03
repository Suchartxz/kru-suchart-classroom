export const pagesBase = process.env.NEXT_PUBLIC_PAGES_BASE || "";
export const sitePath = (path: string) => pagesBase + path;
