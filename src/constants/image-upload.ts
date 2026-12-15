const rasterFormats = [
  { mime: 'image/jpeg', label: 'JPG', extensions: ['.jpg', '.jpeg', '.jpe'] },
  { mime: 'image/png', label: 'PNG', extensions: ['.png'] },
  { mime: 'image/webp', label: 'WebP', extensions: ['.webp'] },
  { mime: 'image/avif', label: 'AVIF', extensions: ['.avif', '.avifs'] },
  { mime: 'image/tiff', label: 'TIFF', extensions: ['.tif', '.tiff'] }
] as const;
const gifFormat = { mime: 'image/gif', label: 'GIF', extensions: ['.gif'] } as const;
const imageFormats = [...rasterFormats, gifFormat] as const;

type ImageUploadFormat = (typeof imageFormats)[number];

function createImageUploadTypes(formats: readonly ImageUploadFormat[]) {
  return {
    mimeTypes: formats.map(({ mime }) => mime),
    editorTypes: formats.map(({ mime }) => mime.slice('image/'.length)),
    accept: formats.flatMap(({ mime, extensions }) => [mime, ...extensions]).join(','),
    label: formats.map(({ label }) => label).join('、')
  };
}

/** 正文和素材接受的图片格式；文件扩展名用于 MIME 缺失时的文件选择器。 */
export const IMAGE_UPLOAD_TYPES = createImageUploadTypes(imageFormats);

/** 封面仅接受非 GIF 的光栅图片。 */
export const COVER_IMAGE_UPLOAD_TYPES = createImageUploadTypes(rasterFormats);

/** 所有上传入口使用相同的单文件字节上限。 */
export const IMAGE_UPLOAD_MAX_MIB = 30;
export const IMAGE_UPLOAD_MAX_BYTES = IMAGE_UPLOAD_MAX_MIB * 1024 * 1024;

/** 给大文件传输及服务器图片处理留出时间，不影响普通请求。 */
export const IMAGE_UPLOAD_TIMEOUT_MS = 120_000;
