import { adminActions, assertAdmin } from './admin.js';
import { shopActions } from './shop.js';
import { fail } from './util.js';

export const runShop = async (ctx, action, input = {}) =>
  Object.hasOwn(shopActions, action) ? shopActions[action](ctx, input) : fail('invalid-argument', 'Unknown request.');
export const runAdmin = async (ctx, action, input = {}) => {
  assertAdmin(ctx);
  return Object.hasOwn(adminActions, action) ? adminActions[action](ctx, input) : fail('invalid-argument', 'Unknown request.');
};
