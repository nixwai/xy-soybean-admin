/** 只保留后端支持的图片文件。 */
export function filterAssetImageFiles(files: readonly File[]): File[] {
  return files.filter(file => ['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type));
}
