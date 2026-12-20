import { IMAGE_UPLOAD_TIMEOUT_MS } from '@/constants/image-upload';
import { request } from '../request';

/** 分页查询文章分类。 */
export function fetchArticleCategoryList(params: Api.Article.CategoryListQuery) {
  return request<Api.Article.Page<Api.Article.Category>>({ url: '/article/category/list', method: 'get', params });
}

/** 创建文章分类。 */
export function fetchArticleCategoryCreate(data: Api.Article.CategoryCreateRequest) {
  return request<Api.Article.Category>({ url: '/article/category/create', method: 'post', data });
}

/** 修改文章分类名称及排序。 */
export function fetchArticleCategoryUpdate(data: Api.Article.CategoryUpdateRequest) {
  return request<Api.Article.Category>({ url: '/article/category/update', method: 'post', data });
}

/** 移除可用的文章分类。 */
export function fetchArticleCategorySoftDelete(data: ApiManagement.IdRequest) {
  return request<null>({ url: '/article/category/soft-delete', method: 'post', data });
}

/** 查询文章读权限下可见的分类选项。 */
export function fetchArticleCategoryOptions(params: Api.Article.CategoryOptionsQuery) {
  return request<Api.Article.Page<Api.Article.CategoryOption>>({
    url: '/article/category-options',
    method: 'get',
    params
  });
}

/** 分页查询当前已发布的文章。 */
export function fetchArticleList(params: Api.Article.ArticleListQuery) {
  return request<Api.Article.Page<Api.Article.ArticleSummary>>({ url: '/article/list', method: 'get', params });
}

/** 查询单篇已发布文章及其当前版本信息。 */
export function fetchArticleDetail(params: ApiManagement.IdRequest) {
  return request<Api.Article.ArticleSummary>({ url: '/article/detail', method: 'get', params });
}

/** 按需读取文章的当前发布正文或指定的历史快照。 */
export function fetchArticleContent(params: Api.Article.ContentQuery) {
  return request<Api.Article.PublishedContent>({ url: '/article/content', method: 'get', params });
}

/** 更新文章的上架状态。 */
export function fetchArticleStatus(data: Api.Article.StatusRequest) {
  return request<Api.Article.ArticleSummary>({ url: '/article/status', method: 'post', data });
}

/** 分页查询文章的版本记录。 */
export function fetchArticleVersionList(params: Api.Article.VersionListQuery) {
  return request<Api.Article.Page<Api.Article.VersionSummary>>({ url: '/article/version/list', method: 'get', params });
}

/** 分页查询当前账号的编辑草稿。 */
export function fetchArticleDraftList(params: Api.Article.DraftListQuery) {
  return request<Api.Article.Page<Api.Article.DraftSummary>>({ url: '/article/draft/list', method: 'get', params });
}

/** 创建一份尚未关联文章的空白草稿。 */
export function fetchArticleDraftCreate() {
  return request<Api.Article.Draft>({ url: '/article/draft/create', method: 'post', data: {} });
}

/** 查询草稿的完整编辑内容。 */
export function fetchArticleDraftDetail(params: ApiManagement.IdRequest) {
  return request<Api.Article.Draft>({ url: '/article/draft/detail', method: 'get', params });
}

/** 获取已有草稿，或根据已发布版本创建编辑草稿。 */
export function fetchArticleDraftOpen(data: Api.Article.DraftOpenRequest) {
  return request<Api.Article.DraftOpenResponse>({ url: '/article/draft/open', method: 'post', data });
}

/** 以指定的已发布版本替换当前草稿内容。 */
export function fetchArticleDraftReset(data: Api.Article.DraftResetRequest) {
  return request<Api.Article.Draft>({ url: '/article/draft/reset', method: 'post', data });
}

/** 保存指定修订的草稿。 */
export function fetchArticleDraftSave(data: Api.Article.DraftSaveRequest) {
  return request<Api.Article.Draft>({ url: '/article/draft/save', method: 'post', data });
}

/** 永久删除指定修订的草稿。 */
export function fetchArticleDraftHardDelete(data: Api.Article.DraftRevisionRequest) {
  return request<null>({ url: '/article/draft/hard-delete', method: 'post', data });
}

/** 查询全部待审核文章。 */
export function fetchArticleReviewList(params: Api.Article.ReviewListQuery) {
  return request<Api.Article.Page<Api.Article.ReviewItem>>({ url: '/article/review/list', method: 'get', params });
}

/** 查询待审核版本的完整预览内容。 */
export function fetchArticleReviewDetail(params: Api.Article.ReviewDetailQuery) {
  return request<Api.Article.ReviewDetail>({ url: '/article/review/detail', method: 'get', params });
}

/** 将本人草稿提交审核。 */
export function fetchArticleReviewSubmit(data: Api.Article.SubmitReviewRequest) {
  return request<Api.Article.SubmitReviewResponse>({ url: '/article/review/submit', method: 'post', data });
}

/** 审核发布待审核版本并上架。 */
export function fetchArticleReviewPublish(data: Api.Article.ReviewActionRequest) {
  return request<Api.Article.ReviewPublishResponse>({ url: '/article/review/publish', method: 'post', data });
}

/** 驳回待审核版本并恢复提交人草稿。 */
export function fetchArticleReviewReject(data: Api.Article.ReviewRejectRequest) {
  return request<Api.Article.ReviewRejectResponse>({ url: '/article/review/reject', method: 'post', data });
}

function uploadArticleImage(url: string, file: File) {
  const data = new FormData();
  data.append('file', file);
  return request<Api.Article.ImageUploadResponse>({
    url,
    method: 'post',
    data,
    timeout: IMAGE_UPLOAD_TIMEOUT_MS,
    headers: { 'Content-Type': 'multipart/form-data' }
  });
}

/** 上传文章正文图片。 */
export function fetchArticleImageUpload(file: File) {
  return uploadArticleImage('/article/image/upload', file);
}

/** 上传非 GIF 的文章封面。 */
export function fetchArticleImageUploadCover(file: File) {
  return uploadArticleImage('/article/image/upload-cover', file);
}
