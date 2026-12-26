import { useEffect, useState } from "react";

export interface FirstPage {
  url: string;
  width: number;
  height: number;
}

type State = { file?: File; page: FirstPage | null; failed: boolean };

const isPdf = (f: File) => /\.pdf$/i.test(f.name);
const isImage = (f: File) => /\.(jpe?g|png)$/i.test(f.name);

/** Chỉ PDF và ảnh xem được nội dung; Word, PowerPoint và link hiện trang trắng */
export const canPreview = (f?: File): f is File => !!f && (isPdf(f) || isImage(f));

async function renderPdf(file: File): Promise<FirstPage> {
  // Tải thư viện khi cần để trang đặt in không nặng thêm; bản legacy chạy được trên điện thoại cũ
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();
  const task = pdfjs.getDocument({ data: await file.arrayBuffer() });
  try {
    const page = await (await task.promise).getPage(1);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: 600 / Math.max(base.width, base.height) });
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    await page.render({ canvasContext: canvas.getContext("2d")!, viewport }).promise;
    return { url: canvas.toDataURL("image/png"), width: canvas.width, height: canvas.height };
  } finally {
    await task.destroy();
  }
}

function readImage(url: string): Promise<FirstPage> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ url, width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = reject;
    img.src = url;
  });
}

/** Ảnh của trang đầu để xem trước thành phẩm (#207) */
export function useFirstPage(file?: File) {
  const [state, setState] = useState<State>({ page: null, failed: false });

  useEffect(() => {
    if (!canPreview(file)) return;
    let active = true;
    const objectUrl = isImage(file) ? URL.createObjectURL(file) : null;
    (objectUrl ? readImage(objectUrl) : renderPdf(file))
      .then((page) => active && setState({ file, page, failed: false }))
      .catch(() => active && setState({ file, page: null, failed: true }));
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [file]);

  const current = state.file === file;
  return {
    page: current ? state.page : null,
    failed: current && state.failed,
    loading: canPreview(file) && !current,
  };
}
