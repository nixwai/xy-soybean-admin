import { ARTICLE_AUTOSAVE_MS } from '../config/article-limits';

/** 只在编辑会话运行时触发 30 秒保存检查。 */
export function useArticleAutosave(tick: () => unknown) {
  let timer: ReturnType<typeof setInterval> | null = null;

  function start() {
    timer ??= setInterval(tick, ARTICLE_AUTOSAVE_MS);
  }

  function stop() {
    if (timer === null) return;
    clearInterval(timer);
    timer = null;
  }

  return { start, stop };
}
