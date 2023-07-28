import {Response, NextFunction} from "express";
import {UserRequest} from "./user.interface";
import {Types} from 'mongoose';
import {constants} from "http2";
import {MongoRequest} from "../middlewares";
import {ApiError} from "../errors";

export const addUserIdToQuery = ({
                                     key = 'userId',
                                     exclusive = false,
                                     string = true, //if is string or ObjectId type
                                 } = {}) => async (req: UserRequest & MongoRequest, res: Response, next: NextFunction): Promise<void> => {
    const userId = string ? req.user?._id : new Types.ObjectId(req.user?._id);
    if(exclusive) {
        req.mongoParams.query[key] = userId;
    }else {
        req.mongoParams.query[key] = {$in: [userId, undefined, null]}
    }
    next();
};

export const addIsSystemElementToQuery = (key = 'userId') => async (req: UserRequest & MongoRequest, res: Response, next: NextFunction): Promise<void> => {
    req.mongoParams.query[key] = null;
    next();
};

export const addUserToBody = ({key = 'userId', string = true} = {}) => async (req: UserRequest, res: Response, next: NextFunction): Promise<void> => {
    const userId = string ? req.user._id : new Types.ObjectId(req.user._id);
    if(Array.isArray(req.body)) {
        req.body.forEach((item) => {
            item[key] = userId;
        });
    } else {
        req.body[key] = userId;
    }
    next();
}

export const validateOwnership = (model, {
                                 paramKey = 'id',
                                 userKey = 'userId',
                                 string = true,
                               } = {}) => async (req: UserRequest, res: Response, next: NextFunction): Promise<void> => {
    const userId = string ? req.user._id : new Types.ObjectId(req.user._id);
    const _id = new Types.ObjectId(req.params[paramKey]);
    let result;
    try {
        result = await model.exists({_id, [userKey]: userId});
    } catch (e) {
        return next(e);
    }
    if(result){
        return next();
    }
    return next(new ApiError(constants.HTTP_STATUS_UNAUTHORIZED, 'Unauthorized', 'You don\'t have the ownership of the element'));
};

export const validateOwnershipOrSystem = (model, {
                                 paramKey = 'id',
                                 userKey = 'userId',
                                 string = true,
                               } = {}) => async (req: UserRequest, res: Response, next: NextFunction): Promise<void> => {
    const userId = string ? req.user?._id : new Types.ObjectId(req.user?._id);
    const _id = new Types.ObjectId(req.params[paramKey]);
    let result;
    try {
        result = await model.exists({_id, [userKey]: {$in: [userId, undefined, null]}});
    } catch (e) {
        return next(e);
    }
    if(result){
        return next();
    }
    return next(new ApiError(constants.HTTP_STATUS_UNAUTHORIZED, 'Unauthorized', 'You don\'t have the ownership of the element'));
};
