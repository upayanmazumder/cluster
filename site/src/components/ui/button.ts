export type ButtonKind = "primary" | "light" | "outline-light" | "outline" | "ghost" | "link" | "link-light";
export type ButtonSize = "sm" | "md" | "lg";
const KINDS: Record<ButtonKind, string> = {
  primary: "btn-primary",
  light: "border-white bg-white text-cap-deep hover:border-dough hover:bg-dough",
  "outline-light": "btn-outline border-white/75 text-white hover:border-white hover:bg-white/15",
  outline: "btn-outline",
  ghost: "btn-ghost",
  link: "btn-link px-0",
  "link-light": "btn-link px-0 text-white",
};
const SIZES: Record<ButtonSize, string> = { sm: "btn-sm", md: "", lg: "btn-lg" };
export function buttonClass(kind: ButtonKind = "primary", size: ButtonSize = "md"): string {
  return ["btn", KINDS[kind], SIZES[size]].filter(Boolean).join(" ");
}
