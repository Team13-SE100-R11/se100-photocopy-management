/**
 * Tải một tệp thật lên Supabase Storage qua signed upload URL (#66).
 */
export async function uploadPrintFile(
  file: File,
  existingFileCount: number,
): Promise<{ bucket: string; path: string }> {
  const res = await fetch("/api/orders/upload-url", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      fileName: file.name,
      mimeType: file.type || undefined,
      sizeBytes: file.size,
      existingFileCount,
    }),
  });
  const data = (await res.json().catch(() => null)) as {
    bucket?: string;
    path?: string;
    signedUrl?: string;
    error?: string;
  } | null;

  if (!res.ok || !data?.signedUrl || !data.path || !data.bucket) {
    throw new Error(data?.error ?? `Không lấy được đường dẫn tải tệp "${file.name}".`);
  }

  const put = await fetch(data.signedUrl, {
    method: "PUT",
    headers: { "content-type": file.type || "application/octet-stream" },
    body: file,
  });
  if (!put.ok) {
    throw new Error(`Tải tệp "${file.name}" lên kho lưu trữ thất bại.`);
  }

  return { bucket: data.bucket, path: data.path };
}
