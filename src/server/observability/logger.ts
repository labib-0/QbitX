export type LogLevel = "info" | "warn" | "error";

export interface StructuredLogContext {
  requestId?: string | null;
  route?: string;
  userId?: string;
  [key: string]: unknown;
}

function writeLog(level: LogLevel, message: string, context?: StructuredLogContext) {
  const timestamp = new Date().toISOString();
  const payload = {
    timestamp,
    level,
    message,
    ...context,
  };

  if (process.env.NODE_ENV === "production") {
    const serialized = JSON.stringify(payload);
    if (level === "error") console.error(serialized);
    else if (level === "warn") console.warn(serialized);
    else console.info(serialized);
    return;
  }

  const reqTag = context?.requestId ? ` [req:${context.requestId.slice(0, 8)}]` : "";
  const routeTag = context?.route ? ` [${context.route}]` : "";
  const prefix = `[QbitX ${level.toUpperCase()}]${reqTag}${routeTag}`;

  if (level === "error") console.error(prefix, message, context || "");
  else if (level === "warn") console.warn(prefix, message, context || "");
  else console.info(prefix, message, context || "");
}

export const logger = {
  info(message: string, context?: StructuredLogContext) {
    writeLog("info", message, context);
  },
  warn(message: string, context?: StructuredLogContext) {
    writeLog("warn", message, context);
  },
  error(message: string, context?: StructuredLogContext) {
    writeLog("error", message, context);
  },
};
