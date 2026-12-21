import { describe, expect, it } from 'vitest';
import { generatedRoutes } from '@/router/elegant/routes';

type RouteNode = {
  meta?: { permission?: string };
  children?: RouteNode[];
};

function collectPermissions(routes: RouteNode[]): string[] {
  return routes
    .flatMap(route => [route.meta?.permission, ...(route.children ? collectPermissions(route.children) : [])])
    .filter((permission): permission is string => Boolean(permission));
}

describe('生成路由配置', () => {
  it('不输出静态权限元数据', () => {
    expect(collectPermissions(generatedRoutes)).toEqual([]);
  });
});
