import {
  COVER_IMAGE_UPLOAD_TYPES,
  IMAGE_UPLOAD_MAX_BYTES,
  IMAGE_UPLOAD_MAX_MIB,
  IMAGE_UPLOAD_TYPES
} from '@/constants/image-upload';

function matchesAscii(bytes: Uint8Array, offset: number, signature: string) {
  return Array.from(signature).every((char, index) => bytes[offset + index] === char.charCodeAt(0));
}

/** 除主品牌外，AVIF 也可在 ftyp 的兼容品牌中声明。 */
function isAvif(bytes: Uint8Array, fileSize: number) {
  if (bytes.length < 16 || !matchesAscii(bytes, 4, 'ftyp')) return false;
  const boxSize = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(0);
  if (boxSize < 16 || boxSize > fileSize || boxSize % 4) return false;
  const hasAvifBrand = (offset: number) => matchesAscii(bytes, offset, 'avif') || matchesAscii(bytes, offset, 'avis');
  if (hasAvifBrand(8)) return true;
  for (let offset = 16; offset + 4 <= Math.min(boxSize, bytes.length); offset += 4) {
    if (hasAvifBrand(offset)) return true;
  }
  return false;
}

function sniffImageMime(bytes: Uint8Array, fileSize: number) {
  if (matchesAscii(bytes, 0, '\xff\xd8\xff')) return 'image/jpeg';
  if (matchesAscii(bytes, 0, '\x89PNG\r\n\x1a\n')) return 'image/png';
  if (matchesAscii(bytes, 0, 'RIFF') && matchesAscii(bytes, 8, 'WEBP')) return 'image/webp';
  if (matchesAscii(bytes, 0, 'GIF87a') || matchesAscii(bytes, 0, 'GIF89a')) return 'image/gif';
  if (matchesAscii(bytes, 0, 'II*\0') || matchesAscii(bytes, 0, 'MM\0*')) return 'image/tiff';
  if (isAvif(bytes, fileSize)) return 'image/avif';
  return null;
}

async function readImageHeader(file: File) {
  const header = file.slice(0, 4096);
  if (typeof header.arrayBuffer === 'function') return new Uint8Array(await header.arrayBuffer());
  return new Promise<Uint8Array>((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener('load', () => resolve(new Uint8Array(reader.result as ArrayBuffer)), { once: true });
    reader.addEventListener('error', () => reject(reader.error), { once: true });
    reader.addEventListener('abort', () => reject(reader.error), { once: true });
    reader.readAsArrayBuffer(header);
  });
}

/** 拦截空文件和超限文件，避免编辑器先读取整张图片。 */
export function getImageUploadSizeIssue(file: File) {
  if (!file.size) return '请选择非空的图片文件';
  if (file.size > IMAGE_UPLOAD_MAX_BYTES) return `单张图片不能超过 ${IMAGE_UPLOAD_MAX_MIB} MiB`;
  return null;
}

/** 校验图片签名，补齐缺失或通用的 MIME，不修改原文件内容。 */
export async function prepareImageUpload(file: File, types = IMAGE_UPLOAD_TYPES) {
  const sizeIssue = getImageUploadSizeIssue(file);
  if (sizeIssue) throw new Error(sizeIssue);
  const header = await readImageHeader(file).catch(() => {
    throw new Error('无法读取图片文件，请重新选择');
  });
  const mime = sniffImageMime(header, file.size);
  const declaredMime = file.type === 'image/x-tiff' ? 'image/tiff' : file.type;
  if (!mime || (declaredMime && declaredMime !== 'application/octet-stream' && declaredMime !== mime)) {
    throw new Error(`仅支持有效的 ${types.label} 图片`);
  }
  if (!types.mimeTypes.includes(mime)) {
    if (mime === 'image/gif' && types === COVER_IMAGE_UPLOAD_TYPES) throw new Error('文章封面不支持 GIF 图片');
    throw new Error(`仅支持有效的 ${types.label} 图片`);
  }
  return file.type === mime ? file : new File([file], file.name, { type: mime, lastModified: file.lastModified });
}
