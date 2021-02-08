import {Invalid, Invalids} from "./Invalid";

export class ApiError extends Error {
    status: number;
    title: string;
    detail?: string;
    invalidBodyAttributes?: Invalid[];
    invalidParams?: Invalid[];

    constructor(status: number, title: string, detail: string, invalids?: Invalids) {
        super(`${title}${detail ? ` - ${detail}` : ''}`);
        this.name = this.constructor.name;
        Error.captureStackTrace(this, this.constructor);

        this.status = status;
        this.title = title;
        this.detail = detail;
        if (invalids) {
            this.invalidParams = invalids.params;
            this.invalidBodyAttributes = invalids.body;
        }
    }
}