const ENV_VAR_PATTERN = /\$\{([^}]+)\}/g;

export function interpolateEnv(obj: unknown): unknown {
  if (typeof obj === 'string') {
    return obj.replace(ENV_VAR_PATTERN, (_match, varName: string) => {
      const value = process.env[varName];
      if (value === undefined) {
        throw new Error(
          `Environment variable "${varName}" is not set. ` +
            `Please set it before running api-snap, or remove the \${${varName}} reference from your config.`
        );
      }
      return value;
    });
  }

  if (Array.isArray(obj)) {
    return obj.map((item) => interpolateEnv(item));
  }

  if (obj !== null && typeof obj === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
      result[key] = interpolateEnv(value);
    }
    return result;
  }

  return obj;
}
