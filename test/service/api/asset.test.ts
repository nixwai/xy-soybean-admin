import { describe, expect, it, vi } from 'vitest';
import { fetchAssetImageUpload } from '@/service/api/asset';

const { request } = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock('@/service/request', () => ({ request }));

describe('素材图片上传 API 请求契约', () => {
  it('保持原有批量 multipart 字段和接口，仅覆盖上传超时', () => {
    const files = [new File(['GIF89a'], 'animation.gif'), new File(['II*\0'], 'photo.tiff')];
    fetchAssetImageUpload('folder-1', files);

    const config = request.mock.lastCall?.[0];
    expect(config).toMatchObject({
      url: '/asset/image/upload',
      method: 'post',
      timeout: 120_000,
      headers: { 'Content-Type': 'multipart/form-data' }
    });
    expect(config.data.get('folderId')).toBe('folder-1');
    expect(config.data.getAll('files')).toEqual(files);
  });
});
