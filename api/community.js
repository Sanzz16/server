'use strict';

const U = require('../lib/util');
const handlers = Object.freeze({
  announcements: (req, res) => require('../lib/handlers/announcements')(req, res),
  feedback: (req, res) => require('../lib/handlers/feedback')(req, res),
  stickers: (req, res) => require('../lib/handlers/stickers')(req, res),
});

function createRouter(routeHandlers) {
  return async (req, res) => {
    const route = req.query && req.query.__handler;
    if (typeof route !== 'string' || !Object.prototype.hasOwnProperty.call(routeHandlers, route)) {
      return U.fail(res, 404, 'Endpoint tidak ditemukan.');
    }
    // Each delegated handler retains its existing method, auth, and validation checks.
    return routeHandlers[route](req, res);
  };
}

module.exports = createRouter(handlers);
module.exports.createRouter = createRouter;
module.exports.routes = Object.keys(handlers);
