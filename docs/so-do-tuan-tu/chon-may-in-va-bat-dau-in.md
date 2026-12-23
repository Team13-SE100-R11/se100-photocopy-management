# Sơ đồ tuần tự: Chọn máy in và bắt đầu in (#53)

Nhân viên là người chọn máy. Hệ thống chỉ gợi ý máy phù hợp và kiểm tra lại điều kiện khi bắt đầu in, không tự gán máy. Ngoại lệ duy nhất: khi báo sự cố, nhân viên có thể chọn để hệ thống chuyển phần còn lại sang máy phù hợp đang rảnh.

```mermaid
sequenceDiagram
    autonumber
    actor NV as Nhân viên
    participant GUI as Màn hình Hàng đợi<br/>(LiveQueueWorkspace)
    participant BUS as Nghiệp vụ hàng đợi<br/>(server action, queue-rules)
    participant DB as Database<br/>(start_queue_entry)

    NV->>GUI: Mở "Hàng đợi & Máy in"
    GUI->>BUS: loadQueueAction()
    BUS->>DB: Đọc lệnh in, máy in, sự cố (RLS: nhân viên, Admin)
    DB-->>BUS: Dữ liệu hiện tại
    BUS-->>GUI: Danh sách lệnh in và máy in
    GUI->>GUI: Xếp thứ tự, tính thời gian chờ,<br/>chọn máy gợi ý <br/> 
    GUI-->>NV: Hàng đợi, cảnh báo sắp trễ

    NV->>GUI: Bấm "Đẩy vào máy" ở một lệnh in
    GUI-->>NV: Danh sách máy: máy gợi ý lên đầu,<br/>máy bận hoặc không phù hợp bị khóa
    NV->>GUI: Chọn máy in
    GUI->>BUS: startEntryAction(lệnh in, máy)
    BUS->>DB: start_queue_entry(lệnh in, máy, lý do)
    DB->>DB: Khóa đơn, máy, lệnh in<br/>rồi kiểm tra điều kiện <br/> 

    alt Không đủ điều kiện
        Note over DB: Lệnh đã có người xử lý,<br/>đơn tạm dừng, chưa nhận cọc,<br/>chưa duyệt bản quyền,<br/>máy không Sẵn sàng hoặc<br/>không in được màu, khổ giấy
        DB-->>BUS: Lỗi nghiệp vụ
        BUS-->>GUI: Nội dung lỗi
        GUI-->>NV: Báo lỗi và tải lại hàng đợi
    else Đủ điều kiện
        DB->>DB: Đơn sang "Đang in", tạo phiên in,<br/>máy sang "Đang in", ghi nhật ký <br/> 
        DB-->>BUS: Thành công
        BUS-->>GUI: Kết quả
        GUI-->>NV: "Đơn ... bắt đầu in trên máy ..."
        DB-)GUI: Realtime báo thay đổi cho các màn hình khác
    end
```

Ảnh để chèn vào báo cáo: [chon-may-in-va-bat-dau-in.png](chon-may-in-va-bat-dau-in.png).

## Quy tắc trong sơ đồ

| Bước | Quy tắc | Nơi cài đặt |
| --- | --- | --- |
| Xếp thứ tự (#86) | Đơn in lại và lệnh chờ máy thay thế lên đầu; sau đó hạn giao, thời điểm vào hàng đợi, mã đơn | `printers/services/queue-rules.ts` |
| Gợi ý máy (#87) | Máy Sẵn sàng in được màu và khổ giấy; ưu tiên máy vừa đủ để máy màu, máy A3 còn trống | `suggestPrinters` |
| Thời gian chờ (#88) | Tổng thời gian ước tính của các lệnh xếp trước chia cho số máy đang hoạt động | `estimateWaitMinutes` |
| Kiểm tra khi bắt đầu | Làm trong một giao dịch, có khóa dòng: hai nhân viên bấm cùng lúc thì chỉ một người bắt đầu được | `start_queue_entry` |
