/** Minimal structured logger interface — inject your own (pino, winston, a test spy, ...). */

export interface Logger {
  debug(message: string, fields?: Record<string, unknown>): void;
  info(message: string, fields?: Record<string, unknown>): void;
  warn(message: string, fields?: Record<string, unknown>): void;
  error(message: string, fields?: Record<string, unknown>): void;
}

function log(level: string, message: string, fields?: Record<string, unknown>): void {
  const line = { level, message, ...fields, timestamp: new Date().toISOString() };
  // eslint-disable-next-line no-console
  console.log(JSON.stringify(line));
}

export const consoleLogger: Logger = {
  debug: (message, fields) => log("debug", message, fields),
  info: (message, fields) => log("info", message, fields),
  warn: (message, fields) => log("warn", message, fields),
  error: (message, fields) => log("error", message, fields),
};

export const silentLogger: Logger = {
  debug: () => {},
  info: () => {},
  warn: () => {},
  error: () => {},
};
