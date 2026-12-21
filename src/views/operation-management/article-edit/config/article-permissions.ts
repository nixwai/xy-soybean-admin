import { PERMISSION_CODE } from '@/constants/permission';

/** 加载与编辑草稿都要求文章读取和编辑权限。 */
export const ARTICLE_EDIT_PERMISSIONS = [PERMISSION_CODE.ARTICLE_READ, PERMISSION_CODE.ARTICLE_EDIT] as const;
