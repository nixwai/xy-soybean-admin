import { describe, expect, it, vi } from 'vitest';
import * as api from '@/service/api/article';

const { request } = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock('@/service/request', () => ({ request }));

const pageQuery = { page: 1, pageSize: 20 };

describe('文章 API 请求契约', () => {
  it.each([
    [
      () => api.fetchArticleCategoryList({ ...pageQuery, name: '公告' }),
      '/article/category/list',
      { ...pageQuery, name: '公告' }
    ],
    [() => api.fetchArticleCategoryOptions(pageQuery), '/article/category-options', pageQuery],
    [() => api.fetchArticleList({ ...pageQuery, isOnline: false }), '/article/list', { ...pageQuery, isOnline: false }],
    [() => api.fetchArticleDetail({ id: 'a1' }), '/article/detail', { id: 'a1' }],
    [() => api.fetchArticleContent({ id: '31' }), '/article/content', { id: '31' }],
    [() => api.fetchArticleContent({ id: '31', versionId: '71' }), '/article/content', { id: '31', versionId: '71' }],
    [
      () => api.fetchArticleVersionList({ ...pageQuery, articleId: 'a1' }),
      '/article/version/list',
      { ...pageQuery, articleId: 'a1' }
    ],
    [() => api.fetchArticleDraftList(pageQuery), '/article/draft/list', pageQuery],
    [() => api.fetchArticleDraftDetail({ id: 'd1' }), '/article/draft/detail', { id: 'd1' }],
    [() => api.fetchArticleReviewList(pageQuery), '/article/review/list', pageQuery],
    [() => api.fetchArticleReviewDetail({ versionId: 'v1' }), '/article/review/detail', { versionId: 'v1' }]
  ] as const)('将查询字段原样交给 GET 请求：%s %s', (fetch, url, params) => {
    fetch();

    expect(request).toHaveBeenLastCalledWith({ url, method: 'get', params });
  });

  const draftRef = { id: 'd1', revision: 2 };
  const editFields = { title: '标题', summary: '', categoryId: null, coverUrl: null, bodyHtml: '<p>正文</p>' };

  it.each([
    [
      () => api.fetchArticleCategoryCreate({ name: '公告', sortOrder: 0 }),
      '/article/category/create',
      { name: '公告', sortOrder: 0 }
    ],
    [
      () => api.fetchArticleCategoryUpdate({ id: 'c1', name: '公告', sortOrder: 0 }),
      '/article/category/update',
      { id: 'c1', name: '公告', sortOrder: 0 }
    ],
    [() => api.fetchArticleCategorySoftDelete({ id: 'c1' }), '/article/category/soft-delete', { id: 'c1' }],
    [() => api.fetchArticleStatus({ id: 'a1', isOnline: false }), '/article/status', { id: 'a1', isOnline: false }],
    [() => api.fetchArticleDraftCreate(), '/article/draft/create', {}],
    [() => api.fetchArticleDraftOpen({ articleId: 'a1' }), '/article/draft/open', { articleId: 'a1' }],
    [
      () => api.fetchArticleDraftOpen({ articleId: 'a1', sourceVersionId: 'v1' }),
      '/article/draft/open',
      { articleId: 'a1', sourceVersionId: 'v1' }
    ],
    [
      () => api.fetchArticleDraftReset({ ...draftRef, sourceVersionId: 'v1' }),
      '/article/draft/reset',
      { ...draftRef, sourceVersionId: 'v1' }
    ],
    [
      () => api.fetchArticleDraftSave({ ...draftRef, ...editFields }),
      '/article/draft/save',
      { ...draftRef, ...editFields }
    ],
    [() => api.fetchArticleDraftHardDelete(draftRef), '/article/draft/hard-delete', draftRef],
    [
      () => api.fetchArticleReviewSubmit({ ...draftRef, expectedCurrentVersionId: null }),
      '/article/review/submit',
      { ...draftRef, expectedCurrentVersionId: null }
    ],
    [
      () => api.fetchArticleReviewPublish({ versionId: 'v1', expectedCurrentVersionId: null }),
      '/article/review/publish',
      { versionId: 'v1', expectedCurrentVersionId: null }
    ],
    [
      () => api.fetchArticleReviewReject({ versionId: 'v1', expectedCurrentVersionId: null, reason: '请修改' }),
      '/article/review/reject',
      { versionId: 'v1', expectedCurrentVersionId: null, reason: '请修改' }
    ]
  ] as const)('将变更字段原样交给 POST 请求：%s %s', (fetch, url, data) => {
    fetch();

    expect(request).toHaveBeenLastCalledWith({ url, method: 'post', data });
  });

  it.each([
    [api.fetchArticleImageUpload, '/article/image/upload'],
    [api.fetchArticleImageUploadCover, '/article/image/upload-cover']
  ] as const)('使用名为 file 的 multipart 字段上传单张图片，并使用图片上传超时', (upload, url) => {
    const file = new File(['test'], 'article.png', { type: 'image/png' });

    upload(file);

    const config = request.mock.lastCall?.[0];
    expect(config).toMatchObject({
      url,
      method: 'post',
      timeout: 120_000,
      headers: { 'Content-Type': 'multipart/form-data' }
    });
    expect(Array.from(config.data.keys())).toEqual(['file']);
    expect(config.data.get('file')).toBe(file);
  });
});
