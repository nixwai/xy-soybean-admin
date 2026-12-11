import { PERMISSION_CODE } from '@/constants/permission';

/** 加载与编辑草稿都要求文章读取和编辑权限。 */
export const ARTICLE_EDIT_PERMISSIONS = [PERMISSION_CODE.ARTICLE_READ, PERMISSION_CODE.ARTICLE_EDIT] as const;

/** 发布需满足草稿编辑权限，并拥有独立的发布权限。 */
export const ARTICLE_PUBLISH_PERMISSIONS = [...ARTICLE_EDIT_PERMISSIONS, PERMISSION_CODE.ARTICLE_PUBLISH] as const;
