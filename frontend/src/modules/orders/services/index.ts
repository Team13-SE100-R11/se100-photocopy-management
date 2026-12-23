export {
  VAT_PCT,
  computeQuote,
  customers,
  defaultConfig,
  configLabel,
  finishings,
  paperSizes,
  papers,
  sampleFiles,
  unitPrice,
} from "./pricing";
export {
  DEPOSIT_PCT,
  PORTAL_VAT_PCT,
  DEPOSIT_THRESHOLD,
  computePortalQuote,
  defaultPortalConfig,
  portalFinishings,
  portalPapers,
  portalSizes,
  samplePortalFiles,
  unitPricePerPage,
} from "./portal-pricing";
export { minutesBetween, normalizeOrderCode, normalizePhone, nowStamp, trackedOrders, trackingSteps } from "./tracking-mock";
export type { CopyrightState, DepositState, OrderItem, TrackedOrder } from "./tracking-mock";
export {
  createReprintOrder,
  getSavedOrders,
  getServerSavedOrders,
  loadSavedOrders,
  saveOrder,
  setDepositState,
  setOrderAbandoned,
  setOrderPayment,
  setOrderStep,
  subscribeOrders,
} from "./tracking-store";
export { setCopyright } from "./tracking-store";

export type * from "./contracts";
