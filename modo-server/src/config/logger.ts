import winston from "winston";
import DailyRotateFile from "winston-daily-rotate-file";

const isProduction = process.env.NODE_ENV === "production";

const logDir = "logs";

const combineOptions = (label?: string) => [
  winston.format.timestamp({ format: "YYYY-MM-DD HH:mm:ss" }),
  winston.format.errors({ stack: true }),
  winston.format.printf(({ timestamp, level, message, stack }) => {
    const prefix = label ? `[${label}] ` : "";
    if (stack) return `${timestamp} ${level}: ${prefix}${message}\n${stack}`;
    return `${timestamp} ${level}: ${prefix}${message}`;
  }),
];

const transports: winston.transport[] = [];

if (isProduction) {
  transports.push(
    new DailyRotateFile({
      dirname: logDir,
      filename: "app-%DATE%.log",
      datePattern: "YYYY-MM-DD",
      maxFiles: "15d",
      level: "info",
      format: winston.format.combine(...combineOptions()),
    }),
    new DailyRotateFile({
      dirname: logDir,
      filename: "error-%DATE%.log",
      datePattern: "YYYY-MM-DD",
      maxFiles: "15d",
      level: "error",
      format: winston.format.combine(...combineOptions()),
    })
  );
} else {
  transports.push(
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        ...combineOptions()
      ),
    })
  );
}

export const logger = winston.createLogger({
  level: isProduction ? "info" : "debug",
  transports,
});

export const stream = {
  write: (message: string) => {
    logger.info(message.trimEnd());
  },
};
