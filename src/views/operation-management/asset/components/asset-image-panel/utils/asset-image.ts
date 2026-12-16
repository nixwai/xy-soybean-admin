/** 将字节数转换为适合后台展示的文件大小。 */
export function formatAssetImageSize(size: number): string {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(2)} MB`;
}

/** 将图片 MIME 类型转换为列表展示名称。 */
export function formatAssetImageType(item: Pick<ApiManagement.AssetImage, 'mimeType'>): string {
  return item.mimeType.replace('image/', '').toUpperCase().replace('JPEG', 'JPG');
}
