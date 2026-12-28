import { expect, test } from "vitest";
import { handOffToAssistant, handOffToOrder, takeAssistantFile, takeOrderHandOff } from "./handoff";

test("giữ đơn đang làm dở khi sang trợ lý rồi quay về, mỗi thứ chỉ lấy được một lần", () => {
  const a = new File(["a"], "a.docx");
  const b = new File(["b"], "a-dinh-dang.docx");
  const files = [{ id: "1" }, { id: "2" }];
  handOffToAssistant(a, files, "2");
  expect(takeAssistantFile()).toBe(a);
  expect(takeAssistantFile()).toBeNull();
  handOffToOrder(b);
  expect(takeOrderHandOff()).toEqual({ file: b, draft: { files, id: "2" } });
  expect(takeOrderHandOff()).toEqual({ file: null, draft: null });
});
