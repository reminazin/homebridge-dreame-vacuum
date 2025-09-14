// Centralized test-environment detection utility
// Avoids scattering env checks across modules

export function isTestEnv(): boolean {
  // Jest sets global.jest and/or JEST_WORKER_ID
  // Also allow NODE_ENV==="test" as a fallback
  // Use loose checks to avoid type coupling in runtime
  const g: any = globalThis as any;
  return !!g?.jest || !!process.env.JEST_WORKER_ID || process.env.NODE_ENV === 'test';
}
