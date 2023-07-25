import {notNullFilter} from "../queryParams.middleware";

describe('queryParams.middleware', () => {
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
        })
    });

    //TODO: test de los otros filtros

});
