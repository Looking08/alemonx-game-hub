/**
 * 上游模块是云崽（Yunzai）插件，直接 import 了 `#components` 这类宿主别名。
 * 这里提供最小实现：配置一律回落到上游代码里的默认值，日志写到 stderr。
 */
export const Config = {
  getDefOrConfig: () => ({}),
  get: () => undefined
}

export const PluginData = {
  get: () => null,
  set: () => {},
  del: () => {}
}

const write = (level, args) => {
  try {
    process.stderr.write(`[alemonjs-wegame][${level}] ${args.map(a => (typeof a === 'string' ? a : JSON.stringify(a))).join(' ')}\n`)
  } catch {
    // stderr 不可写时不影响主流程
  }
}

export const logger = {
  trace: (...a) => write('trace', a),
  debug: (...a) => write('debug', a),
  info: (...a) => write('info', a),
  warn: (...a) => write('warn', a),
  error: (...a) => write('error', a),
  mark: (...a) => write('mark', a)
}
