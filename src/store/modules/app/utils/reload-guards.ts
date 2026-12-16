type PageReloadGuard = () => boolean | Promise<boolean>;

/** 在应用内重建当前页面前，等待页面完成保存或取消刷新。 */
export function createPageReloadGuards() {
  const guards = new Set<PageReloadGuard>();
  let generation = 0;

  function register(guard: PageReloadGuard) {
    guards.add(guard);
    generation += 1;
    return () => {
      if (guards.delete(guard)) generation += 1;
    };
  }

  async function check() {
    const current = generation;
    try {
      // 保存期间目标页面已变化时，原刷新操作不再作用于新页面。
      for (const guard of guards) {
        if (!(await guard()) || generation !== current) return false;
      }
      return true;
    } catch {
      window.$message?.error('未能确认页面保存状态，已取消刷新，请重试。');
      return false;
    }
  }

  return { register, check };
}
