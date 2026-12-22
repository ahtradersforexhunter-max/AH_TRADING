import { AsyncLocalStorage } from 'node:async_hooks';

// Who the current user-panel request belongs to. Admin routes and background
// jobs run without an owner, so they see every record.
const scope = new AsyncLocalStorage<string>();

export function runAsOwner<T>(ownerId: string | undefined, fn: () => T): T {
  return ownerId ? scope.run(ownerId, fn) : scope.exit(fn);
}

export function currentOwner(): string | undefined {
  return scope.getStore();
}

export function isVisible(record: { ownerId?: string }): boolean {
  const owner = scope.getStore();
  return !owner || record.ownerId === owner;
}
