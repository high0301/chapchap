import type { FileRejection } from "react-dropzone";

/** 이미지 끌어다 놓기(react-dropzone)에서 받는 형식. 갤러리·커스텀 이모지 공용 */
export const IMAGE_DROP_ACCEPT = {
  "image/png": [".png"],
  "image/jpeg": [".jpg", ".jpeg"],
  "image/webp": [".webp"],
  "image/gif": [".gif"],
};

/** 놓았지만 받지 않은 파일이 왜 빠졌는지 한 줄로 알린다. */
export function imageRejectMessage(rejections: FileRejection[], maxMb: number) {
  const codes = new Set(rejections.flatMap((r) => r.errors.map((e) => e.code)));
  if (codes.has("file-too-large")) return `${maxMb}MB 넘는 이미지는 뺐습니다.`;
  if (codes.has("file-invalid-type")) return "PNG, JPG, WEBP, GIF 이미지만 올릴 수 있습니다.";
  return "올릴 수 없는 파일은 뺐습니다.";
}
