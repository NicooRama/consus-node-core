import {ApiError} from "../errors/ApiError";
import {Request} from "express";
import {format, loggers, transports, Logger} from 'winston';
import WinstonDailyRotateFile from 'winston-daily-rotate-file';
import {TransformableInfo} from 'logform';
import {Level, Log, Result} from "./logger.interfaces";

const logFormat = format.combine(
    format.json(),
    format.timestamp({format: 'DD-MM-YYYY HH:mm:ss.ss'}),
    format.printf(
        (log: TransformableInfo): string =>
            `${log.timestamp} - ${log.level.toUpperCase()} ${log.message}`,
    ),
);

/**
 * Crea un logger de winston
 * @param {string} filename
 * @returns {winston.Logger}
 */
export const createLogger = (filename: string): Logger => {
    const loggerTransports = [];
    if (filename) {
        loggerTransports.push(
            new WinstonDailyRotateFile({
                filename,
                datePattern: 'YYYY-MM-DD',
                level: 'info',
                maxSize: '5mb',
                maxFiles: '100',
            }),
        );
    }

    loggerTransports.push(
        new transports.Console({
            level: 'info',
        }),
    );

    loggers.add('ApiLogger', {
        format: logFormat,
        transports: loggerTransports,
    });

    return loggers.get('ApiLogger');
};


export class ApiLogger {
    logger: Logger;

    constructor(filename?: string) {
        this.logger = createLogger(filename);
    }


    private log({
                    level,
                    action,
                    result,
                    message,
                    params = {},
                }: Log): void {
        const sections = [
            `Action= ${action}`,
            `Result= ${result}`,
            `Params= ${JSON.stringify(params)}`,
            message,
        ];
        this.logger.log(
            level,
            sections.join(' - '),
        );
    }

    httpError(error: ApiError, req?: Request, params?: object) {
        const action = req ? `${req.method} ${req.originalUrl}` : 'not set';
        const message = `Code= ${error.status} - Message= ${
            error.message
            } - Errors= ${JSON.stringify(error)} - StackTrace= ${error.stack}`;
        this.log({ level: Level.ERROR, message, action, result:  Result.FAIL, params });
    }

    info(msg: string, action: string, result?: Result, params?: object): void {
        const message = `Message= ${msg}`;
        this.log({ level: Level.INFO, message, action, result, params });
    }

    error(
        error: { message: string; stack: string },
        action?: string,
        result?: Result,
        params?: object,
    ): void {
        const message = `Message= ${error.message} - StackTrace= ${error.stack}`;
        this.log({ level: Level.ERROR, message, action, result, params });
    }
};