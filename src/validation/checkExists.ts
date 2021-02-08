import {NextFunction, Request, Response} from "express";
import {Invalid} from "../errors/Invalid";
import {bodyError} from "../errors/error.factory";

export const checkExists = (model, property) => {
    return async (req: Request, res: Response, next: NextFunction) => {
        const value = req.body[property];
        const query: any = {
            [property]: {$regex: new RegExp(`^${value}$`, 'i')}
        };
        if(req.body._id) {
            query._id = {$ne: req.body._id}
        }
        console.log(query);
        const exists = await model.exists(query);
        if(!exists) {
            return next();
        }
        next(bodyError(new Invalid(property, 'is already in use')))
    };
}