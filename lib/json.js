class HttpError extends Error {
  constructor(statusCode, code, message) {
    super(message);
    this.name = 'HttpError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

function jsonMiddleware(options = {}) {
  const limit = options.limit ?? 1024 * 1024;
  if (!Number.isSafeInteger(limit) || limit < 1) {
    throw new TypeError('JSON body limit must be a positive safe integer.');
  }

  return async function parseJson(req, res, next) {
    const contentType = req.headers['content-type'] || '';
    if (!/^application\/json(?:\s*;|$)/i.test(contentType)) {
      return next();
    }

    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > limit) {
        throw new HttpError(413, 'PAYLOAD_TOO_LARGE', 'JSON request body exceeds the allowed size.');
      }
      chunks.push(chunk);
    }

    if (size === 0) {
      req.body = undefined;
      return next();
    }

    try {
      req.body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch {
      throw new HttpError(400, 'INVALID_JSON', 'Request body contains invalid JSON.');
    }

    return next();
  };
}

module.exports = { jsonMiddleware, HttpError };
