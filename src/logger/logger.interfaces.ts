export enum Level {
    INFO = 'info',
    ERROR = 'error',
}

export enum Result {
    SUCCESS = 'SUCCESS',
    FAIL = 'FAIL',
    IN_PROGRESS = 'IN_PROGRESS',
}

export interface Log {
    level: Level;
    message: string;
    action?: string;
    result?: Result;
    params?: { [key: string]: any };
}
