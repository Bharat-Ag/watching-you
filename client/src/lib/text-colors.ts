export const textColorOptions = [
  { value: "dark", label: "Dark" },
  { value: "snow", label: "Snow" },
  { value: "mint", label: "Mint" },
  { value: "gold", label: "Gold" },
  { value: "lilac", label: "Lilac" },
  { value: "coral", label: "Coral" },
] as const;

export type TextColor = (typeof textColorOptions)[number]["value"];

export const textColors: Record<TextColor, string> = {
  dark: "#68736c",
  snow: "#e1e6ed",
  mint: "#9ce2c3",
  gold: "#f0c77e",
  lilac: "#c7adff",
  coral: "#ff9d9d",
};

export function isTextColor(value: unknown): value is TextColor {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(textColors, value);
}
