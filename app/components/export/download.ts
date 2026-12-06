import { exportQuery, type ExportKind, type ExportOptions, type ExportPreview } from "@/lib/export/shared";

async function failure(res: Response) {
  const data = await res.json().catch(() => ({}));
  return new Error(data.error ?? "내보내기에 실패했습니다.");
}

/** 내보내기 창에 띄울 글과 미리보기. ids 가 null 이면 전체. */
export async function fetchExportPreviews(kind: ExportKind, ids: number[] | null): Promise<ExportPreview[]> {
  const res = await fetch(`/api/export/preview${exportQuery(kind, ids)}`, { cache: "no-store" });
  if (!res.ok) throw await failure(res);
  return (await res.json()).items;
}

/** 서버에서 파일(PDF, 아카이브 여러 글은 ZIP)을 만들어 받아 저장한다. 이름은 서버가 정한다. */
export async function downloadExportPdf(kind: ExportKind, ids: number[], options: ExportOptions) {
  const res = await fetch(`/api/export/pdf${exportQuery(kind, ids, options)}`, { cache: "no-store" });
  if (!res.ok) throw await failure(res);

  const disposition = res.headers.get("content-disposition") ?? "";
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(disposition)?.[1];
  const filename = encoded ? decodeURIComponent(encoded) : `${kind === "board" ? "archive" : "logs"}.pdf`;

  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  // 다운로드가 시작될 시간을 준 뒤 정리
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
