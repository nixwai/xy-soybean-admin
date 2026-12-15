declare namespace Api {
  /** 文章管理接口的数据结构。 */
  namespace Article {
    /** 列表分页数据。 */
    type Page<T> = ApiManagement.PageResponse<T>;

    /** 分类名称与创建信息筛选。 */
    interface CategoryListQuery extends ApiManagement.PageQuery {
      name?: string;
      createdByName?: string;
      createdFrom?: string;
      createdTo?: string;
    }

    /** 文章筛选和编辑可选的分类。 */
    interface CategoryOption {
      id: string;
      name: string;
    }

    /** 分类管理中的完整记录。 */
    interface Category extends CategoryOption {
      sortOrder: number;
      createdBy: string;
      createdByName: string;
      createdAt: string;
      updatedAt: string;
    }

    /** 按名称查询分类选项。 */
    interface CategoryOptionsQuery extends ApiManagement.PageQuery {
      name?: string;
    }

    /** 分类表单提交字段。 */
    interface CategoryCreateRequest {
      name: string;
      sortOrder: number;
    }

    /** 更新指定分类。 */
    interface CategoryUpdateRequest extends CategoryCreateRequest, ApiManagement.IdRequest {}

    /** 按标题和分类筛选草稿。 */
    interface DraftListQuery extends ApiManagement.PageQuery {
      title?: string;
      categoryId?: string;
    }

    /** 在草稿筛选字段之外支持文章状态与发布信息。 */
    interface ArticleListQuery extends DraftListQuery {
      isOnline?: boolean;
      createdByName?: string;
      publishedByName?: string;
      publishedFrom?: string;
      publishedTo?: string;
    }

    /** 已发布文章的当前版本和展示状态。 */
    interface ArticleSummary {
      id: string;
      title: string;
      coverUrl: string;
      categoryId: string;
      categoryName: string;
      currentVersionId: string | null;
      version: number;
      isOnline: boolean;
      createdBy: string;
      createdByName: string;
      createdAt: string;
      publishedBy: string;
      publishedByName: string;
      publishedAt: string;
    }

    /** 切换文章的展示状态。 */
    interface StatusRequest extends ApiManagement.IdRequest {
      isOnline: boolean;
    }

    /** 分页查询一篇文章的已发布版本。 */
    interface VersionListQuery extends ApiManagement.PageQuery {
      articleId: string;
    }

    /** 不传版本 ID 时读取文章当前发布版本。 */
    interface ContentQuery extends ApiManagement.IdRequest {
      versionId?: string;
    }

    /** 已发布版本的完整正文与当前文章上下架状态。 */
    interface PublishedContent {
      articleId: string;
      versionId: string;
      version: number;
      title: string;
      summary: string;
      categoryId: string;
      categoryName: string;
      coverUrl: string;
      bodyHtml: string;
      sourceVersionId: string | null;
      isOnline: boolean;
      publishedBy: string;
      publishedByName: string;
      publishedAt: string;
      onlineChangedBy: string;
      onlineChangedByName: string;
      onlineChangedAt: string;
    }

    /** 不可变的已发布版本记录。 */
    interface VersionSummary {
      id: string;
      articleId: string;
      version: number;
      title: string;
      sourceVersionId?: string | null;
      publishedBy: string;
      publishedByName: string;
      publishedAt: string;
    }

    /** 草稿表格中的来源版本、修订号与编辑时间。 */
    interface DraftSummary {
      id: string;
      articleId: string | null;
      sourceVersionId: string | null;
      baseVersionId: string | null;
      revision: number;
      title: string;
      categoryId: string | null;
      categoryName: string | null;
      createdAt: string;
      updatedAt: string;
    }

    /** 包含正文、摘要及封面的可编辑草稿。 */
    interface Draft extends DraftSummary {
      summary: string;
      coverUrl: string | null;
      bodyHtml: string;
    }

    /** 以修订号保护草稿变更，避免覆盖另一编辑会话。 */
    interface DraftRevisionRequest extends ApiManagement.IdRequest {
      revision: number;
    }

    /** 打开文章的现有草稿，或以指定的已发布版本为编辑起点。 */
    interface DraftOpenRequest {
      articleId: string;
      sourceVersionId?: string;
    }

    /** 返回当前草稿，以及使用目标版本前是否需要替换草稿。 */
    interface DraftOpenResponse {
      draft: Draft;
      replacementRequired: boolean;
    }

    /** 确认以指定的历史版本替换草稿内容。 */
    interface DraftResetRequest extends DraftRevisionRequest {
      sourceVersionId: string;
    }

    /** 持久化当前修订下可编辑的文章内容。 */
    interface DraftSaveRequest
      extends DraftRevisionRequest, Pick<Draft, 'title' | 'summary' | 'categoryId' | 'coverUrl' | 'bodyHtml'> {}

    /** 发布时校验当前线上版本；新文章没有当前版本。 */
    interface PublishRequest extends DraftRevisionRequest {
      expectedCurrentVersionId: string | null;
    }

    /** 成功发布的文章及新版本。 */
    interface PublishResponse {
      articleId: string;
      versionId: string;
      version: number;
    }

    /** 文章图片的可访问地址及像素尺寸。 */
    interface ImageUploadResponse {
      url: string;
      width: number;
      height: number;
    }
  }
}
