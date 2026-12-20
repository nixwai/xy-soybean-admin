import { describe, expect, it } from 'vitest';
import { createArticleCategorySearch } from '@/views/operation-management/article-category/config/constants';
import { toCategoryFilters } from '@/views/operation-management/article-category/utils/category-filters';
import {
  createArticleDraftSearch,
  createArticleReviewSearch,
  createArticleSearch
} from '@/views/operation-management/article/config/constants';
import {
  toArticleFilters,
  toArticleReviewFilters,
  toDraftFilters
} from '@/views/operation-management/article/utils/article-filters';

describe('文章列表筛选', () => {
  it('文章、草稿和分类分别维护原有的默认筛选值', () => {
    expect(createArticleSearch()).toEqual({
      title: '',
      categoryId: null,
      isOnline: null,
      createdByName: '',
      publishedByName: '',
      publishedRange: null
    });
    expect(createArticleDraftSearch()).toEqual({ title: '', categoryId: null });
    expect(createArticleReviewSearch()).toEqual({
      title: '',
      categoryId: null,
      submittedByName: '',
      submittedRange: null
    });
    expect(createArticleCategorySearch()).toEqual({ name: '', createdByName: '', createdRange: null });
  });

  it('未选择分类时省略查询ID，避免序列化为空字符串导致后端拒绝', () => {
    expect(toDraftFilters({ title: '', categoryId: null })).toEqual({ title: '', categoryId: undefined });
  });

  it('下架筛选为 false，日期区间覆盖当地所选的全天', () => {
    const date = new Date(2026, 11, 4, 10).getTime();
    const filters = toArticleFilters({
      title: '',
      categoryId: null,
      isOnline: 0,
      createdByName: '',
      publishedByName: '',
      publishedRange: [date, date]
    });

    expect(filters).toMatchObject({
      isOnline: false,
      publishedFrom: new Date(2026, 11, 4).toISOString(),
      publishedTo: new Date(2026, 11, 4, 23, 59, 59, 999).toISOString()
    });
    expect(toDraftFilters({ title: '', categoryId: 'c1' })).toEqual({ title: '', categoryId: 'c1' });
    const submittedAt = new Date(2026, 11, 4, 10).getTime();
    expect(
      toArticleReviewFilters({
        title: '审核',
        categoryId: 'c2',
        submittedByName: '运营',
        submittedRange: [submittedAt, submittedAt]
      })
    ).toEqual({
      title: '审核',
      categoryId: 'c2',
      submittedByName: '运营',
      submittedFrom: new Date(2026, 11, 4).toISOString(),
      submittedTo: new Date(2026, 11, 4, 23, 59, 59, 999).toISOString()
    });
    expect(toCategoryFilters({ name: '分类', createdByName: '张三', createdRange: null })).toEqual({
      name: '分类',
      createdByName: '张三',
      createdFrom: undefined,
      createdTo: undefined
    });
  });

  it('分类筛选的日期区间也使用所选日期的本地全天', () => {
    const first = new Date(2026, 11, 4, 10).getTime();
    const last = new Date(2026, 11, 5, 9).getTime();
    expect(toCategoryFilters({ name: '分类', createdByName: '张三', createdRange: [first, last] })).toEqual({
      name: '分类',
      createdByName: '张三',
      createdFrom: new Date(2026, 11, 4).toISOString(),
      createdTo: new Date(2026, 11, 5, 23, 59, 59, 999).toISOString()
    });
  });
});
