import { NextFunction, Request, Response } from "express";
import { ApiError } from "../utils/ApiError";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Demo accounts may browse every page they can view, but they must never write
 * to the database. This is enforced centrally for every authenticated route.
 */
export const enforceDemoReadOnly = (
  req: Request,
  _res: Response,
  next: NextFunction,
) => {
  if (req.user?.isDemo && !SAFE_METHODS.has(req.method))
    return next(
      ApiError.forbidden(
        "Demo account is read-only. Sign in with your own account to make changes.",
      ),
    );
  next();
};
