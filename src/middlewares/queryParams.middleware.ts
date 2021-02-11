import qs, {ParsedQs} from 'qs';
import {Request, Response, NextFunction} from 'express';
import {createObjectFromString} from "../utils";

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface MongoParams {
    query: Record<string, any> | null;
    projection: Record<string, any> | null;
    sort: Record<string, any> | null;
    specialSort: string | null;
    skip: number;
    limit: number;
}

export interface MongoRequest extends Request {
    mongoParams: MongoParams;
}

interface QueryCustomFilter {
    value?: any;
    query: object;
    key: string;
}

const someFilter = ({value, query, key}: QueryCustomFilter) => {
    // separo las keys
    const keys = key.split('.');
    const firstKey = keys.shift();
    const reference = {};
    //vuelvo a unir las keys menos la primera y lo paso a la funcion
    const values = value.replace('some:', '').split('|');
    if(values[0]) {
        createObjectFromString(reference, keys.join('.'), {$in: values});
        query[firstKey] = {$elemMatch: reference};
    }
    delete query[key];
};

const containsFilter = ({value, query, key}: QueryCustomFilter) => {
    query[key] = (new RegExp(value.replace('contains:', ''), 'i') as any);
};

const includesFilter = ({query, key}: QueryCustomFilter) => {
    query[key] = {$in: (query[key] as string).split('|')} as any
};

const nullFilter = ({query, key}: QueryCustomFilter) => {
    query[key] = null;
};

const notNullFilter = ({query, key}: QueryCustomFilter) => {
    query[key] = {$ne: null};
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const parseFilters = (filters: string | string[] | ParsedQs | ParsedQs[]): any => {
    const query = filters ? qs.parse(filters.toString(), {delimiter: ','}) : null;

    if (query) {
        Object.keys(query).forEach((key: string) => {
            const value = query[key] as string;

            if (value === 'null') {
                nullFilter({query, key});
                return;
            }
            if (value === '!null') {
                notNullFilter(({query, key}));
                return;
            }
            if (value.startsWith('contains:')) {
                containsFilter({value, query, key});
                return;
            }
            if (value.startsWith('some:')) {
                someFilter({value, query, key});
                return;
            }
            if (value.includes('|')) {
                includesFilter({value, query, key})
                return;
            }
        });
    }
    return query || {};
};

export const parseStringToObject = (fields, negativeValue = 0) => {
    const strAggregation = (fields as string).split(',');
    const objectAggregation = {};
    strAggregation.forEach(sp => {
        if (sp.charAt(0) === '-') {
            objectAggregation[sp.substring(1)] = negativeValue
        } else {
            objectAggregation[sp] = 1
        }
    });
    return objectAggregation;
}

/**
 * Transforma los query params en parametros que espera mongo al momento de realizar una query
 *
 * @param {e.Request} req
 * @param {e.Response} res
 * @param {e.NextFunction} next
 */
export const parseQueryParams = (req: MongoRequest, res: Response, next: NextFunction): void => {
    const {filters, fields, sort, specialSort, offset, limit} = req.query;

    // filters[]=basicData.name=Martin,basicData.surname=Ferrari alvarez,email=martin.ferrari.alvarez@gmail.com
    // fields=basicData.name,basicData.surname
    // sort=name,-age

    req.mongoParams = {
        query: parseFilters(filters),
        projection: fields ? parseStringToObject(fields) : null,
        sort: sort ? parseStringToObject(sort, -1) : null,
        specialSort: specialSort as string || null,
        skip: parseInt(offset as string),
        limit: parseInt(limit as string),
    };
    return next();
};
