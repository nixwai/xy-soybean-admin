declare namespace Api {
  /** 文章管理接口的数据结构。 */
  namespace Article {
    /** 列表分页数据。 */
    type Page<T> = ApiManagement.PageResponse<T>;

    /** 版本审核状态。 */
    type VersionStatus = 'pending' | 'published' | 'rejected';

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
      readCount: number;
      createdBy: string;
      createdByName: string;
      createdAt: string;
      publishedBy: string;
      publishedByName: string;
      publishedAt: string;
      onlineChangedBy: string;
      onlineChangedByName: string;
      onlineChangedAt: string;
    }

    /** 切换文章的展示状态。 */
    interface StatusRequest extends ApiManagement.IdRequest {
      isOnline: boolean;
    }

    /** 分页查询一篇文章的全部版本。 */
    interface VersionListQuery extends ApiManagement.PageQuery {
      articleId: string;
    }

    /** 不传版本 ID 时读取文章当前发布版本。 */
    interface ContentQuery extends ApiManagement.IdRequest {
      versionId?: string;
    }

    /** 版本完整正文与文章当前上下架状态。 */
    interface PublishedContent {
      articleId: string;
      versionId: string;
      version: number;
      status: VersionStatus;
      title: string;
      summary: string;
      categoryId: string;
      categoryName: string;
      coverUrl: string;
      bodyHtml: string;
      sourceVersionId: string | null;
      baseVersionId: string | null;
      submittedBy: string;
      submittedByName: string;
      submittedAt: string;
      publishedBy: string | null;
      publishedByName: string | null;
      publishedAt: string | null;
      rejectedBy: string | null;
      rejectedByName: string | null;
      rejectedAt: string | null;
      rejectReason: string | null;
      isOnline: boolean;
      onlineChangedBy: string | null;
      onlineChangedByName: string | null;
      onlineChangedAt: string | null;
    }

    /** 不可变文章版本概要。 */
    interface VersionSummary {
      id: string;
      articleId: string;
      version: number;
      title: string;
      sourceVersionId: string | null;
      status: VersionStatus;
      submittedBy: string;
      submittedByName: string;
      submittedAt: string;
      publishedBy: string | null;
      publishedByName: string | null;
      publishedAt: string | null;
      rejectedBy: string | null;
      rejectedByName: string | null;
      rejectedAt: string | null;
      rejectReason: string | null;
    }

    /** 待审核文章筛选条件。 */
    interface ReviewListQuery extends DraftListQuery {
      submittedByName?: string;
      submittedFrom?: string;
      submittedTo?: string;
    }

    /** 待审核列表项。 */
    interface ReviewItem {
      versionId: string;
      articleId: string;
      version: number;
      title: string;
      coverUrl: string;
      categoryId: string;
      categoryName: string;
      status: 'pending';
      submittedBy: string;
      submittedByName: string;
      submittedAt: string;
      currentVersionId: string | null;
      currentVersion: number;
      isNewArticle: boolean;
    }

    /** 待审核版本完整预览。 */
    interface ReviewDetail extends PublishedContent {
      currentVersionId: string | null;
      currentVersion: number;
      isNewArticle: boolean;
    }

    /** 待审核详情查询参数。 */
    interface ReviewDetailQuery {
      versionId: string;
    }

    /** 提交审核请求。 */
    interface SubmitReviewRequest extends DraftRevisionRequest {
      expectedCurrentVersionId: string | null;
    }

    /** 提交审核结果。 */
    interface SubmitReviewResponse {
      articleId: string;
      versionId: string;
      version: number;
      status: VersionStatus;
    }

    /** 审核发布或驳回请求。 */
    interface ReviewActionRequest {
      versionId: string;
      expectedCurrentVersionId: string | null;
    }

    /** 驳回待审核版本请求。 */
    interface ReviewRejectRequest extends ReviewActionRequest {
      reason?: string;
    }

    /** 审核发布结果。 */
    interface ReviewPublishResponse {
      articleId: string;
      versionId: string;
      version: number;
      isOnline: boolean;
      status: 'published';
    }

    /** 审核驳回结果。 */
    interface ReviewRejectResponse {
      versionId: string;
      status: 'rejected';
      draftId: string;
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
      rejectReason: string | null;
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

    /** 返回复用或新建的个人草稿。 */
    interface DraftOpenResponse {
      draft: Draft;
    }

    /** 确认以指定的历史版本替换草稿内容。 */
    interface DraftResetRequest extends DraftRevisionRequest {
      sourceVersionId: string;
    }

    /** 持久化当前修订下可编辑的文章内容。 */
    interface DraftSaveRequest
      extends DraftRevisionRequest, Pick<Draft, 'title' | 'summary' | 'categoryId' | 'coverUrl' | 'bodyHtml'> {}

    /** 文章图片的可访问地址及像素尺寸。 */
    interface ImageUploadResponse {
      url: string;
      width: number;
      height: number;
    }
  }
}
