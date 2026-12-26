import { badRequest } from '../utils/errors.js';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidUuid(value) {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

export function validateUuidParam(paramName = 'id') {
  return (req, _res, next) => {
    const val = req.params[paramName];
    if (!val || !isValidUuid(val)) {
      return next(badRequest(`Invalid ${paramName} identifier format.`));
    }
    return next();
  };
}
