import qs, {ParsedQs} from 'qs';
import {Request, Response, NextFunction} from 'express';
import {createObjectFromString} from "../utils";
import {Types} from "mongoose";
import {constants} from "http2";
import {ApiError} from "../errors";

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface MongoParams {
    query: Record<string, any> | null;
    projection: Record<string, any> | null;
    sort: Record<string, any> | null;
    specialSort: string | null;
    skip: number;
    limit: number;
    lookup?: any[];
    populate?: any[];
}

export interface MongoRequest extends Request {
    mongoParams: MongoParams;
}

interface QueryModifier {
    value?: any;
    query: object;
    key: string;
}

export const Filter = (condition: (value: any) => boolean, modifier: (params: QueryModifier) => any) => (
    {
        condition,
        modifier
    }
)

export const someFilter = Filter(
    (value: any) => value.startsWith('some:'),
    ({value, query, key}) => {
        // separo las keys
        const keys = key.split('.');
        const firstKey = keys.shift();
        const reference = {};
        //vuelvo a unir las keys menos la primera y lo paso a la funcion
        const values = value.replace('some:', '').split('|');
        if (values[0]) {
            createObjectFromString(reference, keys.join('.'), {$in: values});
            query[firstKey] = {$elemMatch: reference};
        }
        delete query[key];
    }
);


export const withIdFilter = Filter(
    (value: any) => value.startsWith('withId:'),
    ({value, query, key}) => {
        const values = value.replace('withId:', '')
            .split('|')
            .map(id => new Types.ObjectId(id));
        query[key] = {$in: values} as any;
    }
);

/* El texto se busca tal cual: escapado, una regex del cliente no puede trabar el proceso (ReDoS). */
const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/*
 * `contains:a|b` busca cualquiera de los términos (así lo usan los clientes para concatenar nombres).
 * Cada término se escapa por separado: la alternancia de textos literales no abre la puerta a ReDoS.
 */
const containsPattern = (text: string) => {
    const terms = text.split('|').filter(term => term !== '');
    return terms.length > 0 ? terms.map(escapeRegExp).join('|') : '';
};

export const containsFilter = Filter(
    (value: any) => value.startsWith('contains:'),
    ({value, query, key}) => query[key] = (new RegExp(containsPattern(value.replace('contains:', '')), 'i') as any)
);
export const includesFilter = Filter(
    (value: any) => value.includes('|'),
    ({query, key}) => query[key] = {$in: (query[key] as string).split('|')} as any
);

export const nullFilter = Filter(
    (value: any) => value === 'null',
    ({query, key}) => query[key] = null
);

export const notNullFilter = Filter(
    (value: any) => value === '!null',
    ({query, key}) => query[key] = {$ne: null}
);

const filters = [
    nullFilter,
    notNullFilter,
    containsFilter,
    someFilter,
    withIdFilter,
    includesFilter
]

/** Un query param que no se puede convertir en una consulta segura: se responde 400. */
export class InvalidQueryParamError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'InvalidQueryParamError';
    }
}

/* Un campo con un segmento que empieza con `$` sería un operador de Mongo ($where, $expr, ...), no un campo. */
const assertSafeField = (field: string) => {
    if (field.split('.').some(segment => segment.startsWith('$'))) {
        throw new InvalidQueryParamError(`Campo no permitido: ${field}`);
    }
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const parseFilters = (queryFilters: string | string[] | ParsedQs | ParsedQs[]): any => {
    const query = queryFilters ? qs.parse(queryFilters.toString(), {delimiter: ','}) : null;
    if (!query) return {};

    Object.keys(query).forEach((key: string) => {
        assertSafeField(key);
        // `a[$ne]=x` llega como objeto y `a=1,a=2` como array: solo se aceptan textos, los operadores los arman los filtros.
        if (typeof query[key] !== 'string') {
            throw new InvalidQueryParamError(`Filtro no permitido: ${key}`);
        }
        const value = query[key] as string;

        for (let i = 0; i < filters.length; i++) {
            const filter = filters[i];
            if (filter.condition(value)) {
                filter.modifier({value, query, key});
                return;
            }
        }
    });

    return query;
};

export const parseStringToObject = (fields, negativeValue = 0) => {
    if (typeof fields !== 'string') {
        throw new InvalidQueryParamError('Los campos tienen que ser una lista separada por comas');
    }
    const strAggregation = fields.split(',');
    const objectAggregation = {};
    strAggregation.forEach(sp => {
        assertSafeField(sp.charAt(0) === '-' ? sp.substring(1) : sp);
        if (sp.charAt(0) === '-') {
            objectAggregation[sp.substring(1)] = negativeValue
        } else {
            objectAggregation[sp] = 1
        }
    });
    return objectAggregation;
}

/** Máximo de documentos por pedido, salvo que la app configure otro. */
export const DEFAULT_MAX_LIMIT = 1000;

/* `limit` y `offset` llegan como texto: tienen que ser enteros (y `limit`, mayor a 0). */
const parsePositiveInt = (value: any, name: string, min: number): number | null => {
    if (value === undefined || value === '') return null;
    if (typeof value !== 'string' || !/^\d+$/.test(value) || parseInt(value) < min) {
        throw new InvalidQueryParamError(`${name} tiene que ser un entero mayor o igual a ${min}`);
    }
    return parseInt(value);
};

export interface QueryParamsOptions {
    /** Tope de `limit`. Sin `limit`, se devuelve hasta este máximo. */
    maxLimit?: number;
}

/**
 * Transforma los query params en parametros que espera mongo al momento de realizar una query.
 * `limit` tiene un tope (`maxLimit`): sin él, un pedido podía traer la colección entera.
 */
export const createParseQueryParams = ({maxLimit = DEFAULT_MAX_LIMIT}: QueryParamsOptions = {}) =>
    (req: MongoRequest, res: Response, next: NextFunction): void => {
        const {filters, fields, sort, specialSort, offset, limit} = req.query as any;

        // filters[]=basicData.name=Martin,basicData.surname=Ferrari alvarez,email=martin.ferrari.alvarez@gmail.com
        // fields=basicData.name,basicData.surname
        // sort=name,-age

        try {
            req.mongoParams = {
                query: parseFilters(filters),
                projection: fields ? parseStringToObject(fields) : null,
                sort: sort ? parseStringToObject(sort, -1) : null,
                specialSort: specialSort as string || null,
                skip: parsePositiveInt(offset, 'offset', 0) ?? 0,
                limit: Math.min(parsePositiveInt(limit, 'limit', 1) ?? maxLimit, maxLimit),
            };
        } catch (error) {
            // Un filtro inválido (o un id mal formado en `withId:`) es un error del cliente, no un 500.
            if (error instanceof InvalidQueryParamError || error?.name === 'BSONError') {
                return next(new ApiError(constants.HTTP_STATUS_BAD_REQUEST, 'Bad Request', error.message));
            }
            return next(error);
        }
        return next();
    };

export const parseQueryParams = createParseQueryParams();
