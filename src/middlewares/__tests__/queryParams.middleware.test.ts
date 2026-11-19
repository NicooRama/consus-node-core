import {
    containsFilter,
    includesFilter,
    notNullFilter,
    nullFilter,
    parseFilters,
    someFilter,
    withIdFilter,
    InvalidQueryParamError,
    parseQueryParams,
    parseStringToObject,
    createParseQueryParams,
    DEFAULT_MAX_LIMIT
} from "../queryParams.middleware";
import {Types} from "mongoose";
import {ApiError} from "../../errors";

describe('queryParams.middleware', () => {
    describe('filters', () => {
        describe.skip('someFilter', () => {
            describe('condition', () => {
                it('should return true if value starts with some:', () => {
                    expect(someFilter.condition('some:')).toBeTruthy();
                });
                it('should return false if value does not start with some:', () => {
                    expect(someFilter.condition('otherwise')).toBeFalsy();
                });
            });
            describe('modifier', () => {
                it('should return query with some filter', () => {
                    const query = {
                        name: 'some:pepe'
                    };
                    const expected = {
                        name: {$some: 'pepe'}
                    };
                    someFilter.modifier({query, key: 'name', value: query.name});
                    expect(query).toEqual(expected);
                });
            });
        })

        describe('withIdFilter', () => {
            describe('condition', () => {
                it('should return true if value starts with withId:', () => {
                    expect(withIdFilter.condition('withId:')).toBeTruthy();
                });
                it('should return false if value does not start with withId:', () => {
                    expect(withIdFilter.condition('otherwise')).toBeFalsy();
                });
            });

            describe('modifier', () => {
                it('should return query with withId filter', () => {
                    const query = {
                        name: 'withId:64bfccc181a45f80d579faae|64bfcccd3624493a31346321|64bfccd26040a6ae1a831b33'
                    };
                    const expected = {
                        name: {$in: [new Types.ObjectId("64bfccc181a45f80d579faae"), new Types.ObjectId("64bfcccd3624493a31346321"), new Types.ObjectId("64bfccd26040a6ae1a831b33")]}
                    };
                    withIdFilter.modifier({query, key: 'name', value: query.name});
                    expect(query).toEqual(expected);
                });
            });
        });

        describe('containsFilter', () => {
            describe('condition', () => {
                it('should return true if value starts with contains:', () => {
                    expect(containsFilter.condition('contains:')).toBeTruthy();
                });
                it('should return false if value does not start with contains:', () => {
                    expect(containsFilter.condition('otherwise')).toBeFalsy();
                });
            });
            describe('modifier', () => {
                it('should return query with contains filter', () => {
                    const query = {
                        name: 'contains:pepe'
                    };
                    const expected = {
                        name: (new RegExp('pepe', 'i') as any)
                    };
                    containsFilter.modifier({query, key: 'name', value: query.name});
                    expect(query).toEqual(expected);
                });
                it('should match any of the terms separated by |', () => {
                    const query: any = {name: 'contains:pika|char'};
                    containsFilter.modifier({query, key: 'name', value: query.name});
                    expect(query.name.test('Pikachu')).toBeTruthy();
                    expect(query.name.test('Charmander')).toBeTruthy();
                    expect(query.name.test('Bulbasaur')).toBeFalsy();
                });
                it('should escape each term so it is searched literally', () => {
                    const query: any = {name: 'contains:mr. mime|(a+)+'};
                    containsFilter.modifier({query, key: 'name', value: query.name});
                    expect(query.name.source).toEqual('mr\\. mime|\\(a\\+\\)\\+');
                    expect(query.name.test('Mr. Mime')).toBeTruthy();
                    expect(query.name.test('mrx mime')).toBeFalsy();
                });
            });
        });

        describe('includesFilter', () => {
            describe('condition', () => {
                it('should return true if value starts with includes:', () => {
                    expect(includesFilter.condition('foo|bar')).toBeTruthy();
                });
                it('should return false if value does not start with includes:', () => {
                    expect(includesFilter.condition('otherwise')).toBeFalsy();
                });
            });

            describe('modifier', () => {
                it('should return query with includes filter', () => {
                    const query = {
                        name: 'foo|bar'
                    };
                    const expected = {
                        name: {$in: ['foo', 'bar']}
                    };
                    includesFilter.modifier({query, key: 'name', value: query.name});
                    expect(query).toEqual(expected);
                });
            });
        });

        describe('nullFilter', () => {
            describe('condition', () => {
                it('should return true if value is null', () => {
                    expect(nullFilter.condition('null')).toBeTruthy();
                });
                it('should return false if value is not null', () => {
                    expect(nullFilter.condition('otherwise')).toBeFalsy();
                });
            });
            describe('modifier', () => {
                it('should return query with null filter', () => {
                    const query = {
                        name: 'null'
                    };
                    const expected = {
                        name: null
                    };
                    nullFilter.modifier({query, key: 'name', value: query.name});
                    expect(query).toEqual(expected);
                });
            });
        })

        describe('notNullFilter', () => {
            describe('condition', () => {
                it('should return true if value is not null', () => {
                    expect(notNullFilter.condition('!null')).toBeTruthy();
                });
                it('should return false if value is null', () => {
                    expect(notNullFilter.condition('null')).toBeFalsy();
                });
                it('should return false if value is otherwise', () => {
                    expect(notNullFilter.condition('otherwise')).toBeFalsy();
                });
            })
            describe('modifier', () => {
                it('should return query with not null filter', () => {
                    const query = {
                        name: '!null'
                    };
                    const expected = {
                        name: {$ne: null}
                    };
                    notNullFilter.modifier({query, key: 'name'});
                    expect(query).toEqual(expected);
                });
            });
        });

        describe('parseFilters', () => {
            it('parse all filters successfully', () => {
                const query = 'name=contains:pepe,' +
                    'lastname=null,' +
                    'age=!null,' +
                    'productId=withId:64bfccc181a45f80d579faae|64bfcccd3624493a31346321|64bfccd26040a6ae1a831b33,' +
                    'address=foo|bar';
                const expected = {
                    name: (new RegExp('pepe', 'i') as any),
                    lastname: null,
                    age: {$ne: null},
                    productId: {$in: [new Types.ObjectId("64bfccc181a45f80d579faae"), new Types.ObjectId("64bfcccd3624493a31346321"), new Types.ObjectId("64bfccd26040a6ae1a831b33")]},
                    address: {$in: ['foo', 'bar']}
                }
                const result = parseFilters(query);
                expect(result).toEqual(expected);
            });

            it('foo', () => {
                const query = `variant=normal,observations=contains:Btate`;

                const expected = {
                    variant: 'normal',
                    observations: (new RegExp('Btate', 'i') as any),
                }
                const result = parseFilters(query);
                expect(result).toEqual(expected);
            })

            it('busca el texto de contains: tal cual, sin interpretarlo como regex', () => {
                const result = parseFilters('name=contains:(a%2B)%2B$');
                expect(result.name.source).toBe('\\(a\\+\\)\\+\\$');
                expect(result.name.test('xx(a+)+$yy')).toBe(true);
                expect(result.name.test('aaaa')).toBe(false);
            });

            it.each([
                ['$where=sleep(1000)'],
                ['$expr=1'],
                ['a.$where=1'],
                ['name[$ne]=pepe'],
                ['name[$regex]=.*'],
                ['name=a,name=b'],
            ])('rechaza el filtro %s', (query) => {
                expect(() => parseFilters(query)).toThrow(InvalidQueryParamError);
            });
        })
    })

    describe('parseStringToObject', () => {
        it('rechaza campos que son operadores de Mongo', () => {
            expect(() => parseStringToObject('name,$where')).toThrow(InvalidQueryParamError);
            expect(() => parseStringToObject('-$natural', -1)).toThrow(InvalidQueryParamError);
        });

        it('rechaza lo que no es texto (?fields[]=a)', () => {
            expect(() => parseStringToObject(['a'])).toThrow(InvalidQueryParamError);
        });
    });

    describe('parseQueryParams', () => {
        const run = (query: Record<string, any>) => {
            const req = {query} as any;
            const next = jest.fn();
            parseQueryParams(req, {} as any, next);
            return {req, error: next.mock.calls[0][0]};
        };

        it('arma los parámetros de mongo', () => {
            const {req, error} = run({filters: 'name=contains:pe', sort: '-name', limit: '10'});
            expect(error).toBeUndefined();
            expect(req.mongoParams.sort).toEqual({name: -1});
            expect(req.mongoParams.limit).toBe(10);
        });

        it.each([
            [{filters: '$where=sleep(1000)'}],
            [{filters: 'name[$ne]=x'}],
            [{sort: '$natural'}],
            [{filters: 'productId=withId:no-es-un-id'}],
            [{limit: '0'}],
            [{limit: '-5'}],
            [{limit: 'abc'}],
            [{limit: ['10', '20']}],
            [{offset: '-1'}],
        ])('responde 400 con %j', (query) => {
            const {error} = run(query);
            expect(error).toBeInstanceOf(ApiError);
            expect(error.status).toBe(400);
        });

        describe('limit', () => {
            it('sin limit, trae hasta el máximo', () => {
                const {req} = run({});
                expect(req.mongoParams.limit).toBe(DEFAULT_MAX_LIMIT);
                expect(req.mongoParams.skip).toBe(0);
            });

            it('un limit mayor al máximo se recorta', () => {
                expect(run({limit: '999999'}).req.mongoParams.limit).toBe(DEFAULT_MAX_LIMIT);
            });

            it('cada app puede configurar su máximo', () => {
                const req = {query: {limit: '500'}} as any;
                createParseQueryParams({maxLimit: 100})(req, {} as any, jest.fn());
                expect(req.mongoParams.limit).toBe(100);
            });

            it('respeta offset', () => {
                expect(run({offset: '20', limit: '10'}).req.mongoParams).toMatchObject({skip: 20, limit: 10});
            });
        });
    });
});
