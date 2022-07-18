import {checkExistsInSystem, checkExistsInUserOrSystem, nameRegex} from "../checkExists";
import {bodyError, Invalid} from "../../errors";

describe('checkExists', () => {
    describe('nameRegex', () => {
        const match = (word1: string, word2: string, expected = true) => {
            expect(nameRegex(word1).test(word2)).toBe(expected);
        }

        it('matchs same word', () => {
            match('foo','foo');
        });

        it('matchs same word with parentheses', () => {
            match('(foo)','(foo)');
        });

        it('matchs insensitive case', () => {
            match('foo','FOO');
        });

        it('dosen\'t match different words', () => {
            match('foo','bar', false)
        })
    })

    describe('checkExistsInUserOrSystem', () => {
        const next = jest.fn();
        const model = {
            exists: jest.fn(),
        }

        const req = (name: string, userId?: string, entityId?: string): any => {
            const result: any = {
                body: {
                    name
                }
            };
            if(userId){
                result.user = {
                    _id: userId
                }
            }
            if(entityId){
                result.params = {
                    id: entityId
                }
            }
            return result;
        };

        const res: any = {};

        beforeEach(() => {
            next.mockClear();
            model.exists.mockClear();
        })

        it('build property query successfully', async () => {
            model.exists.mockResolvedValueOnce(false);
            const callback = checkExistsInUserOrSystem(model, 'name', 'userId');
            await callback(req('foo'), res, next);
            expect(model.exists).toBeCalledWith({
                name: {
                    $regex: /^foo$/i
                }
            });
            expect(next).toBeCalledWith();
        });

        it('build property and user query successfully', async () => {
            model.exists.mockResolvedValueOnce(false);
            const userId = "1";
            const callback = checkExistsInUserOrSystem(model, 'name', 'userId');
            await callback(req('foo', userId), res, next);
            expect(model.exists).toBeCalledWith({
                name: {
                    $regex: /^foo$/i
                },
                userId,
            });
            expect(next).toBeCalledWith();
        });

        it('build property and params query successfully', async () => {
            model.exists.mockResolvedValueOnce(false);
            const entityId = "1";
            const callback = checkExistsInUserOrSystem(model, 'name', 'userId');
            await callback(req('foo', null, entityId), res, next);
            expect(model.exists).toBeCalledWith({
                name: {
                    $regex: /^foo$/i
                },
                _id: {$ne: entityId}
            });
            expect(next).toBeCalledWith();
        });

        it('build property, user and params query successfully', async () => {
            model.exists.mockResolvedValueOnce(false);
            const userId = "1";
            const entityId = "2";
            const callback = checkExistsInUserOrSystem(model, 'name', 'userId');
            await callback(req('foo', userId, entityId), res, next);
            expect(model.exists).toBeCalledWith({
                name: {
                    $regex: /^foo$/i
                },
                userId,
                _id: {$ne: entityId}
            });
            expect(next).toBeCalledWith();
        });

        it('throws error because entity exists', async () => {
            model.exists.mockResolvedValueOnce(true);
            const userId = "1";
            const entityId = "2";
            const callback = checkExistsInUserOrSystem(model, 'name', 'userId');
            await callback(req('foo', userId, entityId), res, next);
            expect(next).toBeCalledWith(bodyError(new Invalid('name', 'is already in use')));
        })
    });

    describe('checkExistsInSystem', () => {
        const next = jest.fn();
        const model = {
            exists: jest.fn(),
        }

        const req = (name: string, entityId?: string): any => {
            const result: any = {
                body: {
                    name
                }
            };
            if(entityId){
                result.params = {
                    id: entityId
                }
            }
            return result;
        };

        const res: any = {};

        beforeEach(() => {
            next.mockClear();
            model.exists.mockClear();
        })

        it('build property query successfully', async () => {
            model.exists.mockResolvedValueOnce(false);
            const callback = checkExistsInSystem(model, 'name');
            await callback(req('foo'), res, next);
            expect(model.exists).toBeCalledWith({
                name: {
                    $regex: /^foo$/i
                }
            });
            expect(next).toBeCalledWith();
        });

        it('build property and params query successfully', async () => {
            model.exists.mockResolvedValueOnce(false);
            const entityId = "1";
            const callback = checkExistsInUserOrSystem(model, 'name');
            await callback(req('foo', entityId), res, next);
            expect(model.exists).toBeCalledWith({
                name: {
                    $regex: /^foo$/i
                },
                _id: {$ne: entityId}
            });
            expect(next).toBeCalledWith();
        });

        it('throws error because entity exists', async () => {
            model.exists.mockResolvedValueOnce(true);
            const entityId = "2";
            const callback = checkExistsInUserOrSystem(model, 'name');
            await callback(req('foo', entityId), res, next);
            expect(next).toBeCalledWith(bodyError(new Invalid('name', 'is already in use')));
        })
    });
})
