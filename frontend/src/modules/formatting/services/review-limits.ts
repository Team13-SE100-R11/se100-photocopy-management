/** Giới hạn của bản kiểm tra định dạng: chỉ nhận tài liệu ngắn để chi phí AI không đáng kể */
export const REVIEW_LIMITS = { fileMb: 5, paragraphs: 300, noteChars: 3000, fixMb: 3 } as const;
