import {checkExistsInUserOrSystem} from "../checkExists";
import { Types } from "mongoose";
import {bodyError, Invalid} from "../../errors";

describe('checkExists', () => {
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
            const userId = new Types.ObjectId().toString();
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
            const entityId = new Types.ObjectId().toString();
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
            const userId = new Types.ObjectId().toString();
            const entityId = new Types.ObjectId().toString();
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
            const userId = new Types.ObjectId().toString();
            const entityId = new Types.ObjectId().toString();
            const callback = checkExistsInUserOrSystem(model, 'name', 'userId');
            await callback(req('foo', userId, entityId), res, next);
            expect(next).toBeCalledWith(bodyError(new Invalid('name', 'is already in use')));
        })
    })
})
