interface ArticleRequestError {
  response?: { status?: number; data?: { code?: number | string; message?: string; msg?: string } };
}

/** 从请求封装中读取业务错误码及可显示的拒绝原因。 */
export function getArticleRequestError(error: unknown) {
  const response = (error as ArticleRequestError | null | undefined)?.response;
  const rawCode = response?.data?.code;
  const backendCode = /^\d{3,5}$/.test(String(rawCode)) ? Number(rawCode) : null;
  const code = backendCode ?? response?.status ?? null;
  const isRejection = code !== null && /^4\d{2}(?:\d{2})?$/.test(String(code));
  const isPermission = code !== null && /^(?:401|403)(?:\d{2})?$/.test(String(code));
  const rawMessage = response?.data?.message ?? response?.data?.msg;
  const message = isRejection && typeof rawMessage === 'string' ? rawMessage : null;
  return { code, isRejection, isPermission, message };
}
