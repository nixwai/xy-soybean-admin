import { describe, expect, it, vi } from 'vitest';
import { fetchAssetImageUpload } from '@/service/api/asset';
import * as assetApi from '@/service/api/asset';

const { request } = vi.hoisted(() => ({ request: vi.fn().mockResolvedValue({ data: null, error: null }) }));
vi.mock('@/service/request', () => ({ request }));

describe('素材图片上传 API 请求契约', () => {
  it('保持原有批量 multipart 字段和接口，仅覆盖上传超时', async () => {
    const files = [new File(['GIF89a'], 'animation.gif'), new File(['II*\0'], 'photo.tiff')];
    await fetchAssetImageUpload('folder-1', files);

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

describe('素材查询与修改接口契约', () => {
  it('区分本人和全量目录，并原样返回请求层结果', async () => {
    const result = { data: { items: [] }, error: null };
    request.mockResolvedValueOnce(result);
    expect(await assetApi.fetchAssetFolderTree()).toBe(result);
    expect(request).toHaveBeenLastCalledWith({ url: '/asset/folder/tree' });
    await assetApi.fetchAssetFolderTreeAll();
    expect(request).toHaveBeenLastCalledWith({ url: '/asset/folder/tree/all' });
  });

  it('文件夹写操作维持动作路径和请求体', async () => {
    const create = { name: '照片', parentId: 'parent', ownerId: 'owner' };
    await assetApi.fetchAssetFolderCreate(create);
    expect(request).toHaveBeenLastCalledWith({ url: '/asset/folder/create', method: 'post', data: create });
    const update = { id: 'folder-1', name: '新名称' };
    await assetApi.fetchAssetFolderUpdate(update);
    expect(request).toHaveBeenLastCalledWith({ url: '/asset/folder/update', method: 'post', data: update });
    await assetApi.fetchAssetFolderSoftDelete({ id: 'folder-1' });
    expect(request).toHaveBeenLastCalledWith({
      url: '/asset/folder/soft-delete',
      method: 'post',
      data: { id: 'folder-1' }
    });
  });

  it('图片查询保留分页与明确false范围参数', async () => {
    const list = { folderId: 'folder-1', page: 2, pageSize: 10 };
    await assetApi.fetchAssetImageList(list);
    expect(request).toHaveBeenLastCalledWith({ url: '/asset/image/list', params: list });
    const search = { keyword: '照片', all: false, page: 1, pageSize: 20 };
    await assetApi.fetchAssetImageSearch(search);
    expect(request).toHaveBeenLastCalledWith({ url: '/asset/image/search', params: search });
  });

  it('图片改名、移动和软删除传递各自完整载荷', async () => {
    const rename = { id: 'image-1', originalName: '照片.png' };
    await assetApi.fetchAssetImageUpdate(rename);
    expect(request).toHaveBeenLastCalledWith({ url: '/asset/image/update', method: 'post', data: rename });
    const move = { id: 'image-1', folderId: 'folder-2' };
    await assetApi.fetchAssetImageMove(move);
    expect(request).toHaveBeenLastCalledWith({ url: '/asset/image/move', method: 'post', data: move });
    await assetApi.fetchAssetImageSoftDelete({ id: 'image-1' });
    expect(request).toHaveBeenLastCalledWith({
      url: '/asset/image/soft-delete',
      method: 'post',
      data: { id: 'image-1' }
    });
  });
});
