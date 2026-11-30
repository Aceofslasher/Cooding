const PYODIDE_VERSION = '0.28.3'
const PYODIDE_INDEX = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`
const COLD_TIMEOUT_MS = 60_000
const WARM_TIMEOUT_MS = 12_000

const workerSource = `
const INDEX_URL = ${JSON.stringify(PYODIDE_INDEX)}
let runtimePromise = null
let runtimeReady = false

function formatPyError(error) {
  let text = String((error && (error.message || error.toString())) || 'Python error').replace(/^PythonError: ?/, '')
  if (/EOFError/.test(text) && (text.includes('input()') || text.includes('EOF when reading a line'))) {
    text += '\\n\\nThis browser runner has no keyboard input. For this exercise, give the value directly (for example name = "Maya") instead of calling input().'
  }
  return text || 'Python stopped without an error message.'
}

function loadRuntime() {
  return new Promise((resolve, reject) => {
    try {
      self.importScripts(INDEX_URL + 'pyodide.js')
      if (typeof self.loadPyodide !== 'function') throw new Error('The Python runtime did not load.')
      self.loadPyodide({ indexURL: INDEX_URL }).then(resolve, reject)
    } catch (error) {
      reject(error)
    }
  })
}

self.onmessage = async (event) => {
  const message = event.data || {}
  if (message.type !== 'run') return
  let stdout = ''
  let namespace = null
  try {
    if (!runtimePromise) {
      self.postMessage({ type: 'status', id: message.id, status: 'loading' })
      runtimePromise = loadRuntime()
    }
    const pyodide = await runtimePromise
    runtimeReady = true
    pyodide.setStdout({ batched: (text) => { stdout += text + '\\n' } })
    pyodide.setStderr({ batched: () => {} })
    namespace = pyodide.toPy({ __name__: '__main__' })
    await pyodide.runPythonAsync(String(message.code || ''), { globals: namespace })
    self.postMessage({ type: 'result', id: message.id, result: { output: stdout, error: '', executionStatus: 'success' } })
  } catch (error) {
    const text = formatPyError(error)
    if (!runtimeReady) {
      self.postMessage({ type: 'result', id: message.id, result: {
        output: stdout,
        error: 'The Python runtime could not be loaded. Check your internet connection and try again. ' + text,
        executionStatus: 'infrastructure_error',
      } })
    } else {
      self.postMessage({ type: 'result', id: message.id, result: {
        output: stdout,
        error: text,
        executionStatus: /SyntaxError|IndentationError|TabError/.test(text) ? 'compile_error' : 'runtime_error',
      } })
    }
  } finally {
    try { if (namespace) namespace.destroy() } catch (error) { /* a destroyed namespace is harmless */ }
  }
}
`

let worker = null
let sequence = 0
let runtimeReady = false
let activeRequest = null
const waiting = []

export function cleanPythonError(raw) {
  const lines = String(raw || '')
    .split('\n')
    .map((line) => line
      .replace(/^PythonError:\s*/, '')
      .replace(/File "<exec>"/g, 'File "your code"'))
  const learner = lines.findLastIndex((line) => /^\s*File "your code", line \d+/.test(line))
  if (learner >= 0) return lines.slice(learner).join('\n').trim()
  if (lines.some((line) => /Traceback \(most recent call last\)/.test(line))) {
    const errorLine = lines.findLastIndex((line) => /^\w[\w.]*(Error|Exception):/.test(line))
    if (errorLine >= 0) return lines[errorLine].trim()
  }
  return lines.join('\n').trim()
}

function stopWorker() {
  if (worker) {
    worker.terminate()
    worker = null
  }
  runtimeReady = false
}

function ensureWorker() {
  if (worker) return worker
  const url = URL.createObjectURL(new Blob([workerSource], { type: 'text/javascript' }))
  worker = new Worker(url)
  URL.revokeObjectURL(url)
  worker.addEventListener('message', (event) => handleMessage(event.data))
  worker.addEventListener('error', () => {
    stopWorker()
    deliver({ output: '', error: 'The Python runtime stopped unexpectedly. Try running again.', executionStatus: 'infrastructure_error' })
  })
  return worker
}

function deliver(result) {
  if (!activeRequest) return
  window.clearTimeout(activeRequest.timer)
  const { resolve } = activeRequest
  activeRequest = null
  resolve(result)
  const next = waiting.shift()
  if (next) startRequest(next)
}

function handleMessage(data = {}) {
  if (!activeRequest || data.id !== activeRequest.id) return
  if (data.type === 'status' && data.status === 'loading') {
    activeRequest.onStatus?.('loading')
    return
  }
  if (data.type === 'result') {
    const result = data.result || { output: '', error: 'Python returned no result.', executionStatus: 'infrastructure_error' }
    if (result.error && (result.executionStatus === 'compile_error' || result.executionStatus === 'runtime_error')) {
      result.error = cleanPythonError(result.error)
    }
    if (result.executionStatus === 'success') runtimeReady = true
    deliver(result)
  }
}

function startRequest(request) {
  const id = ++sequence
  const timeoutMs = runtimeReady ? WARM_TIMEOUT_MS : COLD_TIMEOUT_MS
  const currentWorker = ensureWorker()
  activeRequest = { id, resolve: request.resolve, onStatus: request.onStatus, timer: null }
  activeRequest.timer = window.setTimeout(() => {
    if (!activeRequest) return
    const wasReady = runtimeReady
    stopWorker()
    deliver({
      output: '',
      error: wasReady
        ? 'Python code stopped after 12 seconds. Check for an endless loop, then run again.'
        : 'Python took too long to start. The first run downloads the runtime, so check your connection and try again.',
      executionStatus: 'time_limit',
    })
  }, timeoutMs)
  request.onStatus?.('starting')
  currentWorker.postMessage({ type: 'run', id, code: String(request.code || '') })
}

export function runPython(code, { onStatus } = {}) {
  return new Promise((resolve) => {
    const request = { code, resolve, onStatus }
    if (activeRequest) waiting.push(request)
    else startRequest(request)
  })
}

export function isPythonRuntimeReady() {
  return runtimeReady
}
