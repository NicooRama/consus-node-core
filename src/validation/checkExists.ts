import {NextFunction, Request, Response} from "express";
import {Invalid} from "../errors/Invalid";
import {bodyError} from "../errors/error.factory";
import {UserRequest} from "../user";

export const nameRegex = (value) => {
    return new RegExp(`^${value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
}

export const checkExistsInSystem = (model, property) => {
    return async (req: Request, res: Response, next: NextFunction) => {
        const value = req.body[property];
        const query: any = {
            [property]: {$regex: nameRegex(value)}
        };
        if(req.params && req.params.id) {
            query._id = {$ne: req.params.id}
        };
        let exists;
        try {
            exists = await model.exists(query);
        } catch (e) {
            return next(e);
        }
        if(!exists) {
            return next();
        }
        next(bodyError(new Invalid(property, 'is already in use')))
    }
}

export const existsInUserOrSystem = async (
    {
        model,
        entity,
        property,
        userId,
        params = null,
        userIdKey = 'userId'
    }
) => {
    const value = entity[property];
    const query: any = {
        [property]: {$regex: nameRegex(value)}
    };
    if (userId) {
        query[userIdKey] = userId;
    }
    if (params && params.id) {
        query._id = {$ne: params.id}
    };
    return await model.exists(query);
}

export const checkExistsInUserOrSystem = (model, property, userIdKey = 'userId') => {
    return async (req: UserRequest, res: Response, next: NextFunction) => {
        let exists;
        try {
            exists = await existsInUserOrSystem(
                {
                    model,
                    entity: req.body,
                    property,
                    userId: req.user?._id,
                    params: req.params as any,
                    userIdKey,
                }
            )
        } catch (e) {
            return next(e);
        }
        if(!exists) {
            return next();
        }
        next(bodyError(new Invalid(property, 'is already in use')))
    }
}
