import { expect, test } from "@playwright/test";
import { clearMockStorage, createPdfFile } from "./helpers";

test.describe("Luồng đặt đơn từ xa đến giao nhận (#131)", () => {
  test("đơn > 200.000đ có cọc 50% và gia công: đặt in -> xác nhận cọc -> in -> KCS -> thu tiền mặt -> bàn giao -> Đã giao", async ({
    page,
  }) => {
    await page.goto("/order");
    await clearMockStorage(page);
    await page.reload({ waitUntil: "networkidle" });

    await expect(page.getByRole("main").getByText("Trần Thị Mai")).toBeVisible();
    await expect(page.getByRole("button", { name: "chọn tệp", exact: true })).toBeVisible();

    // Tải tệp PDF 10 trang (bộ đếm trang tự nhận 10 trang)
    const pdf = await createPdfFile("Bao_cao_E2E.pdf", 10);
    await page.locator('input[aria-label="Chọn tệp tài liệu"]').setInputFiles(pdf);
    await expect(page.getByText("1 tệp • 10 trang")).toBeVisible();

    // Cấu hình in: A4, In màu, 12 bản, Đóng gáy lò xo -> 228.000đ (giảm 5% cho 120 trang) + 120.000đ = 348.000đ, cọc 174.000đ
    await page.getByRole("radio", { name: "In màu" }).click();
    await page.locator('input[id^="copies-"]').fill("12");
    await page.locator("label", { hasText: "Đóng gáy lò xo" }).click();

    const quoteAside = page.locator("aside");
    await expect(quoteAside.getByText("348.000đ")).toBeVisible();
    await expect(quoteAside.getByText("174.000đ").first()).toBeVisible();

    // Chưa tick cam kết bản quyền thì không gửi được
    const submitBtn = quoteAside.getByRole("button", { name: "Đặt in và đặt cọc" });
    await expect(submitBtn).toBeDisabled();
    await page.getByLabel(/Tôi cam kết có quyền sao chép/).check();
    await expect(submitBtn).toBeEnabled();
    await submitBtn.click();

    // Hộp thoại đặt cọc VietQR mở ra
    const depositDialog = page.getByRole("dialog");
    await expect(depositDialog).toBeVisible();
    const depositTitle = (await depositDialog.locator("#deposit-title").textContent()) ?? "";
    const codeMatch = /#(DH-\d{6}-\d{3})/.exec(depositTitle);
    expect(codeMatch, `Không tách được mã đơn từ "${depositTitle}"`).not.toBeNull();
    const orderCode = codeMatch![1];

    await expect(depositDialog.getByText("174.000đ")).toBeVisible();
    await depositDialog.getByRole("button", { name: "Tôi đã chuyển khoản" }).click();
    await expect(page.locator('div[role="status"]')).toContainText(orderCode);

    // Nhân viên xác nhận nhận cọc để đơn vào hàng đợi in
    await page.goto("/staff/payments");
    const depositRow = page.locator("li", { hasText: orderCode });
    await expect(depositRow).toBeVisible();
    await depositRow.locator(`input[aria-label="Mã giao dịch cọc ${orderCode}"]`).fill("FT2612250001");
    await depositRow.getByRole("button", { name: "Xác nhận đã nhận cọc" }).click();
    await expect(page.locator('div[role="status"]')).toContainText(
      `${orderCode}: đã xác nhận nhận cọc 174.000đ`,
    );

    // Nhân viên xử lý in tại /staff/printing
    await page.goto("/staff/printing");
    const waitingCol = page.locator('section[aria-label="Chờ duyệt file & Xếp lịch"]');
    const waitingCard = waitingCol.locator("article", { hasText: orderCode });
    await expect(waitingCard).toBeVisible();
    await waitingCard.getByRole("button", { name: "Đẩy vào máy" }).click();

    // Máy đơn sắc bị khóa với đơn màu; chọn máy màu MI-03
    const printerList = waitingCard.locator('ul[aria-label="Chọn máy in"]');
    await expect(printerList.getByRole("button", { name: /MI-04/ })).toBeDisabled();
    await expect(printerList.getByRole("button", { name: /MI-04/ })).toContainText("Không in màu");
    await printerList.getByRole("button", { name: /MI-03/ }).click();

    // Ghi nhận sản lượng in 120 bản đạt, hoàn tất in
    const printingCol = page.locator('section[aria-label="Đang in tại máy"]');
    const printingCard = printingCol.locator("article", { hasText: orderCode });
    await expect(printingCard).toBeVisible();
    await printingCard.getByLabel("Bản đạt vừa in").fill("120");
    await printingCard.getByLabel("Bản hỏng").fill("0");
    await printingCard.getByRole("button", { name: "Lưu sản lượng" }).click();
    await expect(printingCard.getByText("100%")).toBeVisible();
    await printingCard.getByRole("button", { name: /Hoàn tất in/ }).click();

    // Qua bước gia công & KCS rồi chuyển sang thu ngân / giao
    const finishingCol = page.locator('section[aria-label="Đang gia công & KCS"]');
    const finishingCard = finishingCol.locator("article", { hasText: orderCode });
    await expect(finishingCard).toBeVisible();
    await finishingCard.getByRole("button", { name: "Đạt KCS" }).click();

    const readyCol = page.locator('section[aria-label="Hoàn tất - Sẵn sàng giao"]');
    const readyCard = readyCol.locator("article", { hasText: orderCode });
    await expect(readyCard).toBeVisible();
    await readyCard.getByRole("button", { name: "Chuyển thu ngân / Giao" }).click();
    await expect(page.locator('div[role="status"]')).toContainText(`${orderCode} đã chuyển sang giao nhận.`);

    // Thu phần còn lại 174.000đ bằng tiền mặt rồi xác nhận giao hàng
    await page.goto("/staff/payments");
    const settlementRow = page.locator("table tbody tr", { hasText: orderCode });
    await expect(settlementRow).toBeVisible();
    await expect(settlementRow.getByText("348.000đ")).toBeVisible();
    await expect(settlementRow.getByText("174.000đ")).toBeVisible();
    await expect(settlementRow.getByRole("button", { name: "Xác nhận đã nhận đủ" })).toBeDisabled();

    await settlementRow.getByRole("button", { name: "Thu tiền" }).click();
    const payDialog = page.getByRole("dialog");
    await expect(payDialog).toBeVisible();
    await expect(payDialog.getByText("174.000đ").first()).toBeVisible();
    await payDialog.getByRole("tab", { name: "Tiền mặt" }).click();
    await payDialog.locator("#cash-in").fill("200000");
    await expect(payDialog.getByText(/Tiền thối lại:/)).toContainText("26.000đ");
    await payDialog.getByRole("button", { name: "Xác nhận đã thu tiền" }).click();

    await expect(settlementRow.getByText("Đã thanh toán")).toBeVisible();
    const handoverBtn = settlementRow.getByRole("button", { name: "Xác nhận đã nhận đủ" });
    await expect(handoverBtn).toBeEnabled();
    await handoverBtn.click();
    await expect(settlementRow.getByText("Đã nhận đủ")).toBeVisible();
    await expect(page.locator('div[role="status"]')).toContainText(
      `${orderCode}: khách đã xác nhận nhận đủ tài liệu.`,
    );

    // Khách kiểm tra trang theo dõi đơn thấy trạng thái Đã giao
    await page.goto("/order/tracking");
    await page.locator('section[aria-label="Đơn gần đây"]').getByRole("button", { name: new RegExp(orderCode) }).click();
    const detailPanel = page.locator("section[aria-live='polite']");
    await expect(detailPanel).toContainText(`#${orderCode}`);
    await expect(detailPanel).toContainText("348.000đ");
    await expect(detailPanel).toContainText("0đ");
    await expect(detailPanel).toContainText("Đã xác nhận đặt cọc");
    await expect(
      page.locator('section[aria-label="Đơn gần đây"]').getByRole("button", { name: new RegExp(orderCode) }),
    ).toContainText("Đã giao");
  });

  test("đơn ≤ 200.000đ không cọc, không gia công: đặt in -> máy rảnh MI-04 -> thu VietQR -> bàn giao -> Đã giao", async ({
    page,
  }) => {
    await page.goto("/order");
    await clearMockStorage(page);
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.getByRole("main").getByText("Trần Thị Mai")).toBeVisible();

    const pdf = await createPdfFile("Slide_E2E.pdf", 5);
    await page.locator('input[aria-label="Chọn tệp tài liệu"]').setInputFiles(pdf);
    await expect(page.getByText("1 tệp • 5 trang")).toBeVisible();

    await page.locator('input[id^="copies-"]').fill("4");
    const quoteAside = page.locator("aside");
    await expect(quoteAside.getByText("6.000đ").first()).toBeVisible();
    await expect(quoteAside.getByText("Không cần đặt cọc, trả tiền khi nhận.")).toBeVisible();

    await page.getByLabel(/Tôi cam kết có quyền sao chép/).check();
    await quoteAside.getByRole("button", { name: "Đặt in", exact: true }).click();

    const statusBanner = page.locator('div[role="status"]');
    await expect(statusBanner).toBeVisible();
    const statusText = (await statusBanner.textContent()) ?? "";
    const codeMatch = /#(DH-\d{6}-\d{3})/.exec(statusText);
    expect(codeMatch, `Không tách được mã đơn từ "${statusText}"`).not.toBeNull();
    const orderCode = codeMatch![1];

    // Nhân viên đẩy vào máy đen trắng dự phòng MI-04
    await page.goto("/staff/printing");
    const waitingCard = page
      .locator('section[aria-label="Chờ duyệt file & Xếp lịch"]')
      .locator("article", { hasText: orderCode });
    await expect(waitingCard).toBeVisible();
    await waitingCard.getByRole("button", { name: "Đẩy vào máy" }).click();
    await waitingCard.locator('ul[aria-label="Chọn máy in"]').getByRole("button", { name: /MI-04/ }).click();

    const printingCard = page
      .locator('section[aria-label="Đang in tại máy"]')
      .locator("article", { hasText: orderCode });
    await expect(printingCard).toBeVisible();
    await printingCard.getByLabel("Bản đạt vừa in").fill("20");
    await printingCard.getByLabel("Bản hỏng").fill("0");
    await printingCard.getByRole("button", { name: "Lưu sản lượng" }).click();
    await printingCard.getByRole("button", { name: /Hoàn tất in/ }).click();

    // Không có gia công nên sang thẳng Hoàn tất - Sẵn sàng giao
    const readyCard = page
      .locator('section[aria-label="Hoàn tất - Sẵn sàng giao"]')
      .locator("article", { hasText: orderCode });
    await expect(readyCard).toBeVisible();
    await readyCard.getByRole("button", { name: "Chuyển thu ngân / Giao" }).click();

    // Thu bằng VietQR và giao nhận
    await page.goto("/staff/payments");
    const settlementRow = page.locator("table tbody tr", { hasText: orderCode });
    await expect(settlementRow).toBeVisible();
    await settlementRow.getByRole("button", { name: "Thu tiền" }).click();

    const payDialog = page.getByRole("dialog");
    const confirmPayBtn = payDialog.getByRole("button", { name: "Xác nhận đã thu tiền" });
    await expect(confirmPayBtn).toBeDisabled();
    await payDialog.locator("#txn-id").fill("FT2612250002");
    await expect(confirmPayBtn).toBeEnabled();
    await confirmPayBtn.click();

    await settlementRow.getByRole("button", { name: "Xác nhận đã nhận đủ" }).click();
    await expect(settlementRow.getByText("Đã nhận đủ")).toBeVisible();

    await page.goto("/order/tracking");
    const mineItem = page
      .locator('section[aria-label="Đơn gần đây"]')
      .getByRole("button", { name: new RegExp(orderCode) });
    await expect(mineItem).toContainText("Đã giao");
    await mineItem.click();
    await expect(page.locator("section[aria-live='polite']")).toContainText("0đ");
  });

  test("kiểm tra ràng buộc định dạng tệp và đường link Google Drive / OneDrive", async ({ page }) => {
    await page.goto("/order");
    await clearMockStorage(page);
    await page.reload({ waitUntil: "networkidle" });

    // Tệp sai định dạng
    await page.locator('input[aria-label="Chọn tệp tài liệu"]').setInputFiles({
      name: "malware.exe",
      mimeType: "application/octet-stream",
      buffer: Buffer.from("MZ"),
    });
    await expect(page.locator('p[role="alert"]').first()).toContainText("sai định dạng");

    // Link ngoài miền cho phép
    const linkInput = page.locator('input[aria-label="Đường link Google Drive hoặc OneDrive"]');
    await linkInput.fill("https://example.com/a.pdf");
    await page.getByRole("button", { name: "Thêm link" }).click();
    await expect(page.locator('p[role="alert"]').first()).toContainText(
      "Chỉ nhận đường link Google Drive hoặc OneDrive",
    );

    // Link Google Drive hợp lệ
    await linkInput.fill("https://drive.google.com/file/d/demo123/view");
    await page.getByRole("button", { name: "Thêm link" }).click();
    await expect(page.getByText("Tài liệu từ link drive.google.com", { exact: true })).toBeVisible();
    await expect(page.getByText("Chờ duyệt", { exact: true })).toBeVisible();
  });
});
