import { describe, expect, it, vi } from 'vitest';
import { createPageReloadGuards } from '@/store/modules/app/utils/reload-guards';

describe('应用内页面刷新保护', () => {
  it('没有页面保护时允许刷新', async () => {
    expect(await createPageReloadGuards().check()).toBe(true);
  });
  it('等待页面保存结果，用户取消时不得卸载页面', async () => {
    const guards = createPageReloadGuards();
    const response = Promise.withResolvers<boolean>();
    const save = vi.fn(() => response.promise);
    guards.register(save);
    const check = guards.check();
    expect(save).toHaveBeenCalledOnce();
    response.resolve(false);
    expect(await check).toBe(false);
  });
  it('页面保存成功或卸载解除注册后允许刷新', async () => {
    const guards = createPageReloadGuards();
    const allowed = vi.fn().mockResolvedValue(true);
    const cancel = vi.fn().mockResolvedValue(false);
    const stop = guards.register(cancel);
    guards.register(allowed);
    expect(await guards.check()).toBe(false);
    stop();
    expect(await guards.check()).toBe(true);
    expect(allowed).toHaveBeenCalledOnce();
  });

  it('保存期间页面保护已替换，不刷新新的页面上下文', async () => {
    const guards = createPageReloadGuards();
    const pending = Promise.withResolvers<boolean>();
    const stop = guards.register(() => pending.promise);
    const checking = guards.check();
    stop();
    guards.register(() => true);
    pending.resolve(true);
    expect(await checking).toBe(false);
  });

  it('页面保护抛错时拒绝刷新，之后仍可重新检查', async () => {
    const guards = createPageReloadGuards();
    const check = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(true);
    guards.register(check);
    expect(await guards.check()).toBe(false);
    expect(await guards.check()).toBe(true);
  });
});
