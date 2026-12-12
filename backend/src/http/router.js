/**
 * Enrutador HTTP minimalista con soporte para parámetros de ruta (:id)
 * para desacoplar cada módulo de negocio en su propio archivo.
 */
function compilePattern(path) {
  const paramNames = [];
  const escaped = path
    .split('/')
    .map((segment) => {
      if (segment.startsWith(':') && segment.length > 1) {
        paramNames.push(segment.slice(1));
        return '([^/]+)';
      }
      return segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    })
    .join('/');

  return {
    paramNames,
    regex: paramNames.length > 0 ? new RegExp(`^${escaped}$`) : null,
  };
}

export class Router {
  constructor() {
    this.routes = [];
  }

  register(method, path, handler) {
    const compiled = compilePattern(path);
    this.routes.push({
      method: method.toUpperCase(),
      path,
      handler,
      regex: compiled.regex,
      paramNames: compiled.paramNames,
    });
  }

  get(path, handler) {
    this.register('GET', path, handler);
  }

  post(path, handler) {
    this.register('POST', path, handler);
  }

  put(path, handler) {
    this.register('PUT', path, handler);
  }

  patch(path, handler) {
    this.register('PATCH', path, handler);
  }

  delete(path, handler) {
    this.register('DELETE', path, handler);
  }

  match(method, pathname) {
    const normalized = method.toUpperCase();
    for (const route of this.routes) {
      if (route.method !== normalized) continue;
      if (!route.regex) {
        if (route.path === pathname) {
          return { ...route, params: {} };
        }
        continue;
      }
      const m = route.regex.exec(pathname);
      if (m) {
        const params = {};
        for (let i = 0; i < route.paramNames.length; i++) {
          params[route.paramNames[i]] = decodeURIComponent(m[i + 1]);
        }
        return { ...route, params };
      }
    }
    return null;
  }
}
