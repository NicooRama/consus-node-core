import {NextFunction, Request, Response} from "express";
import {Invalid} from "../errors/Invalid";
import {bodyError} from "../errors/error.factory";
import {UserRequest} from "../user";

export const checkExists = (model, property) => {
    return async (req: Request, res: Response, next: NextFunction) => {
        const value = req.body[property];
        const query: any = {
            [property]: {$regex: new RegExp(`^${value}$`, 'i')}
        };
        if(req.params && req.params.id) {
            query._id = {$ne: req.params.id}
        }
        const exists = await model.exists(query);
        if(!exists) {
            return next();
        }
        next(bodyError(new Invalid(property, 'is already in use')))
    };
};

export const checkExistsInSystem = (model, property) => {
    return async (req: UserRequest, res: Response, next: NextFunction) => {
        const value = req.body[property];
        const query: any = {
            [property]: {$regex: new RegExp(`^${value}$`, 'i')}
        };
        if(req.params && req.params.id) {
            query._id = {$ne: req.params.id}
        };
        const exists = await model.exists(query);
        if(!exists) {
            return next();
        }
        next(bodyError(new Invalid(property, 'is already in use')))
    }
}

export const checkExistsInUserOrSystem = (model, property, userIdKey = 'userId') => {
    return async (req: UserRequest, res: Response, next: NextFunction) => {
        const value = req.body[property];
        const query: any = {
            [property]: {$regex: new RegExp(`^${value}$`, 'i')}
        };
        if(req.user) {
            query[userIdKey] = req.user._id;
        }
        if(req.params && req.params.id) {
            query._id = {$ne: req.params.id}
        };
        const exists = await model.exists(query);
        if(!exists) {
            return next();
        }
        next(bodyError(new Invalid(property, 'is already in use')))
    }
}
