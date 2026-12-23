/** Which sheet goes with which journey. */
export type SheetKind = "buyer" | "seller";
export const sheetKindFor = (journey: string): SheetKind | null =>
  journey === "sell" ? "seller" : journey === "buy" || journey === "finance" ? "buyer" : null;
export const SHEET_NAME: Record<SheetKind, string> = { buyer: "Buyer acquisition sheet", seller: "Seller net sheet" };
export const SHEET_CREATE: Record<SheetKind, string> = { buyer: "Create buyer acquisition sheet", seller: "Create seller net sheet" };
export const SHEET_BLURB: Record<SheetKind, string> = {
  buyer: "See the cash you need to close and your monthly payment, with loan fees, title, taxes and escrows included. Try different prices and down payments, then save, print or download it.",
  seller: "See what you'd walk away with after your payoff, commission, taxes and fees. Try different prices, then save, print or download it.",
};
