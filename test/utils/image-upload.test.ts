import { describe, expect, it, vi } from 'vitest';
import { prepareImageUpload } from '@/utils/image-upload';

const avif = '\0\0\0\x18ftypmif1\0\0\0\0miafavif';
const heic = '\0\0\0\x18ftypheic\0\0\0\0mif1heic';

describe('图片上传检测', () => {
  it.each([
    ['image/jpeg', Uint8Array.of(255, 216, 255)],
    ['image/png', Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10)],
    ['image/webp', 'RIFF\x10\0\0\0WEBP'],
    ['image/avif', avif],
    ['image/tiff', 'II*\0'],
    ['image/tiff', 'MM\0*'],
    ['image/gif', 'GIF87a'],
    ['image/gif', 'GIF89a']
  ])('使用签名补齐通用 MIME：%s', async (type, signature) => {
    const file = new File([signature], 'unnamed', { type: 'application/octet-stream', lastModified: 123 });
    const image = await prepareImageUpload(file);

    expect(image).toMatchObject({ name: file.name, type, size: file.size, lastModified: 123 });
    expect(await image.arrayBuffer()).toEqual(await file.arrayBuffer());
  });

  it.each([
    new File([heic], 'heic.avif'),
    new File(['<svg/>'], 'svg.png'),
    new File(['GIF89a'], 'gif.png', { type: 'image/png' })
  ])('拒绝不可用或伪装的图片：$name', async file => {
    await expect(prepareImageUpload(file)).rejects.toThrow('仅支持');
  });

  it('切片没有 arrayBuffer 时使用 FileReader', async () => {
    const reader = class extends EventTarget {
      result = new TextEncoder().encode('GIF89a').buffer;
      readAsArrayBuffer() {
        this.dispatchEvent(new Event('load'));
      }
    };
    const file = new File(['GIF89a'], 'animation.gif');
    vi.spyOn(file, 'slice').mockReturnValueOnce({} as Blob);
    vi.stubGlobal('FileReader', reader);
    try {
      await expect(prepareImageUpload(file)).resolves.toMatchObject({ type: 'image/gif' });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
