/**
 * Billing rules for the current branch. These will come from
 * Settings > Tax configuration once the Laravel API is connected.
 */
export const billingConfig = {
  /** Optional service charge for dine-in. It is voluntary in India, so it is off by default. */
  serviceChargePercent: 5,
  serviceChargeDefault: false,
  /** Flat packing charge for takeaway and delivery orders */
  packingCharge: 30,
  /** Flat delivery fee for direct delivery orders (aggregators charge the guest themselves) */
  deliveryFee: 40,
  /** GST rate applied on service, packing and delivery charges */
  chargesTaxRate: 5,
  /** Highest percent discount a cashier can give */
  maxDiscountPercent: 50,
  /** Intra-state sale: GST is split into CGST + SGST */
  placeOfSupply: "Karnataka (29)",
  /**
   * UPI ID shown in the payment QR. This is a placeholder on a non-existent
   * bank handle, so test scans cannot send real money. Replace it in Settings.
   */
  upiVpa: "saffrontable@examplebank",
  upiPayeeName: "Saffron Table",
} as const;
