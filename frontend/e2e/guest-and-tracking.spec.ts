import { expect, test } from "@playwright/test";
import { clearMockStorage, createPdfFile } from "./helpers";

test.describe("Luồng khách vãng lai và tra cứu đơn (#132)", () => {
  test("khách vãng lai đặt đơn từ xa và tra cứu bằng mã đơn + SĐT (chuẩn hóa định dạng, từ chối sai SĐT)", async ({
    page,
  }) => {
    await page.goto("/order");
    await clearMockStorage(page);
    await page.reload({ waitUntil: "networkidle" });

    await expect(page.locator("#guest-name")).toBeVisible();
    await expect(page.locator("#guest-phone")).toBeVisible();

    const pdf = await createPdfFile("Ho_so_vang_lai.pdf", 4);
    await page.locator('input[aria-label="Chọn tệp tài liệu"]').setInputFiles(pdf);
    await expect(page.getByText("1 tệp • 4 trang")).toBeVisible();

    const quoteAside = page.locator("aside");
    const submitBtn = quoteAside.getByRole("button", { name: "Đặt in", exact: true });
    await expect(submitBtn).toBeDisabled();
    await expect(quoteAside).toContainText("Vui lòng nhập họ tên và số điện thoại");

    await page.locator("#guest-name").fill("Nguyễn Văn Vãng Lai");
    await page.locator("#guest-phone").fill("0988 777 666");
    await page.getByRole("radio", { name: "In màu" }).click();
    await expect(quoteAside.getByText("8.000đ").first()).toBeVisible();

    await page.getByLabel(/Tôi cam kết có quyền sao chép/).check();
    await expect(submitBtn).toBeEnabled();
    await submitBtn.click();

    const statusBanner = page.locator('div[role="status"]');
    await expect(statusBanner).toBeVisible();
    const statusText = (await statusBanner.textContent()) ?? "";
    const codeMatch = /#(DH-\d{6}-\d{3})/.exec(statusText);
    expect(codeMatch, `Không tách được mã đơn từ "${statusText}"`).not.toBeNull();
    const orderCode = codeMatch![1];

    // Vào trang tra cứu: không lộ danh sách đơn của tài khoản
    await page.goto("/order/tracking");
    await expect(page.locator('section[aria-label="Đơn gần đây"]')).toHaveCount(0);

    const codeInput = page.locator('input[aria-label="Mã đơn hàng"]');
    const phoneInput = page.locator('input[aria-label="Số điện thoại đặt đơn"]');

    // Sai SĐT bị từ chối
    await codeInput.fill(orderCode);
    await phoneInput.fill("0911 000 999");
    await phoneInput.press("Enter");
    await expect(page.locator('p[role="alert"]')).toContainText(
      "Không tìm thấy đơn hàng với mã đơn và số điện thoại này",
    );

    // Đúng mã đơn (thêm # và chữ thường) + SĐT viết liền -> vẫn tìm thấy
    await codeInput.fill(`#${orderCode.toLowerCase()}`);
    await phoneInput.fill("0988777666");
    await phoneInput.press("Enter");

    const detailPanel = page.locator("section[aria-live='polite']");
    await expect(detailPanel).toContainText(`#${orderCode}`);
    await expect(detailPanel).toContainText("Ho_so_vang_lai");
    await expect(detailPanel).toContainText("8.000đ");
    await expect(detailPanel).toContainText("Chờ kiểm tra");
  });

  test("khách vãng lai bỏ đơn ≥ 2 lần bị yêu cầu trả trước 100% và tra cứu thấy trạng thái cọc", async ({
    page,
  }) => {
    await page.goto("/order");
    await clearMockStorage(page);
    await page.reload({ waitUntil: "networkidle" });

    await page.locator("#guest-name").fill("Phạm Gia Hân");
    await page.locator("#guest-phone").fill("0938 445 566");

    const pdf = await createPdfFile("Tai_lieu_prepay.pdf", 10);
    await page.locator('input[aria-label="Chọn tệp tài liệu"]').setInputFiles(pdf);
    await page.getByRole("radio", { name: "In màu" }).click();
    await page.locator('input[id^="copies-"]').fill("11");

    const quoteAside = page.locator("aside");
    await expect(quoteAside).toContainText("Cần trả trước toàn bộ (số điện thoại đã bỏ đơn từ 2 lần)");
    await expect(quoteAside.getByText("209.000đ").first()).toBeVisible();
    await expect(quoteAside.getByText("0đ", { exact: true })).toBeVisible();

    await page.getByLabel(/Tôi cam kết có quyền sao chép/).check();
    await quoteAside.getByRole("button", { name: "Đặt in và đặt cọc" }).click();

    const depositDialog = page.getByRole("dialog");
    await expect(depositDialog).toBeVisible();
    await expect(depositDialog.getByText("209.000đ")).toBeVisible();
    const depositTitle = (await depositDialog.locator("#deposit-title").textContent()) ?? "";
    const codeMatch = /#(DH-\d{6}-\d{3})/.exec(depositTitle);
    expect(codeMatch, `Không tách được mã đơn từ "${depositTitle}"`).not.toBeNull();
    const orderCode = codeMatch![1];

    await depositDialog.getByRole("button", { name: "Tôi đã chuyển khoản" }).click();

    await page.goto("/order/tracking");
    await page.locator('input[aria-label="Mã đơn hàng"]').fill(orderCode);
    await page.locator('input[aria-label="Số điện thoại đặt đơn"]').fill("0938445566");
    await page.locator('input[aria-label="Số điện thoại đặt đơn"]').press("Enter");

    const detailPanel = page.locator("section[aria-live='polite']");
    await expect(detailPanel).toContainText("Đặt cọc 209.000đ");
    await expect(detailPanel).toContainText("Đã báo chuyển khoản – chờ nhân viên xác nhận");
  });

  test("khách vãng lai bỏ đơn ≥ 2 lần đặt đơn nhỏ ≤ 200.000đ vẫn phải trả trước 100% (#222)", async ({
    page,
  }) => {
    await page.goto("/order");
    await clearMockStorage(page);
    await page.reload({ waitUntil: "networkidle" });

    await page.locator("#guest-name").fill("Phạm Gia Hân");
    await page.locator("#guest-phone").fill("0938 445 566");

    const pdf = await createPdfFile("Don_nho_prepay.pdf", 10);
    await page.locator('input[aria-label="Chọn tệp tài liệu"]').setInputFiles(pdf);
    await page.getByRole("radio", { name: "In màu" }).click();

    const quoteAside = page.locator("aside");
    await expect(quoteAside).toContainText("Cần trả trước toàn bộ (số điện thoại đã bỏ đơn từ 2 lần)");
    await expect(quoteAside.getByText("20.000đ").first()).toBeVisible();
    await expect(quoteAside.getByText("0đ", { exact: true })).toBeVisible();

    await page.getByLabel(/Tôi cam kết có quyền sao chép/).check();
    await quoteAside.getByRole("button", { name: "Đặt in và đặt cọc" }).click();

    const depositDialog = page.getByRole("dialog");
    await expect(depositDialog).toBeVisible();
    await expect(depositDialog.getByText("20.000đ")).toBeVisible();
    const depositTitle = (await depositDialog.locator("#deposit-title").textContent()) ?? "";
    const codeMatch = /#(DH-\d{6}-\d{3})/.exec(depositTitle);
    expect(codeMatch, `Không tách được mã đơn từ "${depositTitle}"`).not.toBeNull();
    const orderCode = codeMatch![1];

    await depositDialog.getByRole("button", { name: "Tôi đã chuyển khoản" }).click();

    await page.goto("/order/tracking");
    await page.locator('input[aria-label="Mã đơn hàng"]').fill(orderCode);
    await page.locator('input[aria-label="Số điện thoại đặt đơn"]').fill("0938445566");
    await page.locator('input[aria-label="Số điện thoại đặt đơn"]').press("Enter");

    const detailPanel = page.locator("section[aria-live='polite']");
    await expect(detailPanel).toContainText("Đặt cọc 20.000đ");
    await expect(detailPanel).toContainText("Đã báo chuyển khoản – chờ nhân viên xác nhận");
  });

  test("tra cứu đơn mẫu của khách vãng lai DH-250524-015 và từ chối SĐT khách khác", async ({
    page,
  }) => {
    await page.goto("/order/tracking");
    const codeInput = page.locator('input[aria-label="Mã đơn hàng"]');
    const phoneInput = page.locator('input[aria-label="Số điện thoại đặt đơn"]');

    await codeInput.fill("DH-250524-015");
    await phoneInput.fill("0977 888 999");
    await phoneInput.press("Enter");

    const detailPanel = page.locator("section[aria-live='polite']");
    await expect(detailPanel).toContainText("Hồ sơ xin việc (3 bộ)");
    await expect(detailPanel).toContainText("Hôm nay 16:00");

    await phoneInput.fill("0912 345 678");
    await phoneInput.press("Enter");
    await expect(page.locator('p[role="alert"]')).toContainText(
      "Không tìm thấy đơn hàng với mã đơn và số điện thoại này",
    );
  });

  test("tự tra cứu: nhận số +84, bỏ kết quả cũ khi đang sửa số", async ({ page }) => {
    await page.goto("/order/tracking", { waitUntil: "networkidle" });
    const phoneInput = page.locator('input[aria-label="Số điện thoại đặt đơn"]');
    await page.locator('input[aria-label="Mã đơn hàng"]').fill("DH-250524-015");

    await phoneInput.fill("0912 345 678");
    const notFound = page.getByText("Không tìm thấy đơn hàng với mã đơn và số điện thoại này");
    await expect(notFound).toBeVisible();

    await phoneInput.fill("0977");
    await expect(notFound).toHaveCount(0);

    await phoneInput.fill("+84 977 888 999");
    await expect(page.locator("section[aria-live='polite']")).toContainText("#DH-250524-015");

    await phoneInput.fill("+84 977 888 9990");
    await expect(notFound).toHaveCount(0);
  });

  test("chặn khách vãng lai truy cập khu vực nội bộ /staff và /admin", async ({ page }) => {
    await page.goto("/staff/printing");
    await expect(page).toHaveURL(/\/login/);

    await page.goto("/admin");
    await expect(page).toHaveURL(/\/login/);
  });
});
