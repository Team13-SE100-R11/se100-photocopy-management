export {
  VAT_PCT,
  computeQuote,
  customers,
  defaultConfig,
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
export type { DepositState, TrackedOrder } from "./tracking-mock";
export { getSavedOrders, getServerSavedOrders, loadSavedOrders, saveOrder, setDepositState, setOrderStep, subscribeOrders } from "./tracking-store";
