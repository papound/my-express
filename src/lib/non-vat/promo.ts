export interface Buy3Get1Result {
  eligibleQty: number;
  freeCount: number;
  minUnitPrice: number;
  discountAmount: number;
}

export function calculateBuy3Get1Discount(
  items: Array<{ unit?: string; quantity: number; unit_price: number }>,
  enabled: boolean
): Buy3Get1Result {
  const eligible = items.filter(
    (item) => (item.unit ?? "").trim() === "ตัว" && Number(item.quantity) > 0
  );
  const eligibleQty = eligible.reduce((sum, item) => sum + Number(item.quantity || 0), 0);

  if (eligible.length === 0) {
    return { eligibleQty: 0, freeCount: 0, minUnitPrice: 0, discountAmount: 0 };
  }

  const minUnitPrice = Math.min(
    ...eligible.map((item) => Math.max(0, Number(item.unit_price) || 0))
  );

  if (!enabled || eligibleQty < 4) {
    return { eligibleQty, freeCount: 0, minUnitPrice, discountAmount: 0 };
  }

  const freeCount = Math.floor(eligibleQty / 4);
  const discountAmount = Math.round(freeCount * minUnitPrice * 100) / 100;
  return { eligibleQty, freeCount, minUnitPrice, discountAmount };
}
