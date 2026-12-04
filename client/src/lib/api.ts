const apiBaseUrl =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ??
  (process.env.NODE_ENV === "development" ? "http://localhost:4000" : "");

export function apiUrl(path: string) {
  return `${apiBaseUrl}${path}`;
}
