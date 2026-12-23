/** Cửa hàng chỉ bàn giao tại quầy: chờ khách đến nhận, hoặc khách đã xác nhận nhận đủ */
export type HandoverStatus = "pending" | "done";
export type HandoverChannel = "pickup";

export type * from "./contracts";
