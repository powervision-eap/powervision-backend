import { MODULE_CONTROLLER_MAP } from './module-mappings';

describe('MODULE_CONTROLLER_MAP', () => {
  it('should be a non-empty record', () => {
    expect(Object.keys(MODULE_CONTROLLER_MAP).length).toBeGreaterThan(0);
  });

  it('should map every module to a controller file', () => {
    for (const [module, controller] of Object.entries(MODULE_CONTROLLER_MAP)) {
      expect(module).toBeTruthy();
      expect(controller).toMatch(/\.controller\.ts$/);
    }
  });
});
