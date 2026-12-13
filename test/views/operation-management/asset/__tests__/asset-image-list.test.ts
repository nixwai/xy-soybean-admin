// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { createApp, nextTick, ref } from 'vue';
import { createPinia } from 'pinia';
import AssetImageList from '@/views/operation-management/asset/components/asset-image-panel/components/asset-image-list.vue';
import { useAssetImageStore } from '@/views/operation-management/asset/components/asset-image-panel/store/asset-image-store';
import { useAssetContextStore } from '@/views/operation-management/asset/store';

const { fetchAssetImageList, fetchAssetImageSearch } = vi.hoisted(() => ({
  fetchAssetImageList: vi.fn(),
  fetchAssetImageSearch: vi.fn()
}));
vi.mock('@/service/api', () => ({ fetchAssetImageList, fetchAssetImageSearch }));
vi.mock('@/views/operation-management/asset/components/asset-image-panel/hooks/use-asset-image-access', () => ({
  useAssetImageAccess: () => ({ canRead: ref(true), getImageActions: () => [] })
}));

const failure = { data: null, error: new Error('查询失败') };
const image = { id: 'new', originalName: 'new.png', url: '/new.png', mimeType: 'image/png', size: 1024 };
const success = { data: { items: [image], total: 1 } };
const errorTitle = '素材加载失败';

let dispose: (() => void) | undefined;
afterEach(() => {
  dispose?.();
  vi.resetAllMocks();
});

function mountList() {
  const root = document.createElement('div');
  const pinia = createPinia();
  const app = createApp(AssetImageList).use(pinia);
  useAssetContextStore(pinia).setSelectedNode({ key: 'folder', label: '目录', nodeType: 'folder', ownerId: 'owner' });
  app.mount(root);
  dispose = () => app.unmount();
  return { root, store: useAssetImageStore(pinia) };
}

it.each([false, true])('最新搜索成功后不展示旧请求的失败提示（拒绝：%s）', async rejected => {
  const old = Promise.withResolvers<typeof failure>();
  fetchAssetImageList.mockReturnValueOnce(old.promise);
  fetchAssetImageSearch.mockResolvedValueOnce(success);
  const { root, store } = mountList();
  store.commitSearch('new');
  await vi.waitFor(() => expect(root.querySelector('[aria-label="查看 new.png"]')).not.toBeNull());

  if (rejected) old.reject(failure.error);
  else old.resolve(failure);
  await new Promise(resolve => setTimeout(resolve, 0));

  expect(root.textContent).not.toContain(errorTitle);
  expect(root.querySelector('[aria-label="查看 new.png"]')).not.toBeNull();
});

it('旧搜索成功不会隐藏最新搜索的错误，且保留上次加载的图片', async () => {
  fetchAssetImageList.mockResolvedValueOnce(success);
  const { root, store } = mountList();
  await vi.waitFor(() => expect(root.querySelector('[aria-label="查看 new.png"]')).not.toBeNull());

  const old = Promise.withResolvers<typeof success>();
  fetchAssetImageSearch.mockReturnValueOnce(old.promise).mockResolvedValueOnce(failure);
  store.commitSearch('old');
  await nextTick();
  store.commitSearch('latest');
  await vi.waitFor(() => expect(root.textContent).toContain(errorTitle));

  old.resolve({ data: { items: [], total: 0 } });
  await new Promise(resolve => setTimeout(resolve, 0));

  expect(root.textContent).toContain(errorTitle);
  expect(root.querySelector('[aria-label="查看 new.png"]')).not.toBeNull();
});

it('旧异常不会结束最新请求的加载，最新异常清空素材和选中项', async () => {
  fetchAssetImageList.mockResolvedValueOnce(success);
  const { root, store } = mountList();
  await vi.waitFor(() => expect(store.selectedImage?.id).toBe(image.id));

  const old = Promise.withResolvers<typeof success>();
  const latest = Promise.withResolvers<typeof success>();
  fetchAssetImageSearch.mockReturnValueOnce(old.promise).mockReturnValueOnce(latest.promise);
  store.commitSearch('old');
  await nextTick();
  store.commitSearch('latest');
  await nextTick();

  old.reject(failure.error);
  await new Promise(resolve => setTimeout(resolve, 0));
  expect(store.loading).toBe(true);
  expect(store.selectedImage?.id).toBe(image.id);
  expect(root.textContent).not.toContain(errorTitle);

  latest.reject(failure.error);
  await vi.waitFor(() => expect(root.textContent).toContain(errorTitle));
  expect(store.loading).toBe(false);
  expect(store.items).toEqual([]);
  expect(store.total).toBe(0);
  expect(store.selectedId).toBeNull();
  expect(root.querySelector('[aria-label="查看 new.png"]')).toBeNull();
});
