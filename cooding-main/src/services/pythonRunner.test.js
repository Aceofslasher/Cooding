import test from 'node:test'
import assert from 'node:assert/strict'
import { cleanPythonError } from './pythonRunner.js'

test('removes runtime-internal frames but keeps learner code frames', () => {
  const raw = [
    'Traceback (most recent call last):',
    '  File "/lib/python3.13/site-packages/_pyodide/_base.py", line 597, in eval_code_async',
    '    await CodeRunner(',
    '  File "<exec>", line 2, in <module>',
    '    print(score + 1)',
    "NameError: name 'score' is not defined",
  ].join('\n')
  const cleaned = cleanPythonError(raw)
  assert.doesNotMatch(cleaned, /site-packages/)
  assert.match(cleaned, /"your code", line 2/)
  assert.match(cleaned, /NameError: name 'score' is not defined/)
})

test('strips the Pyodide error prefix and tolerates empty input', () => {
  assert.equal(cleanPythonError('PythonError: ValueError: bad value'), 'ValueError: bad value')
  assert.equal(cleanPythonError(''), '')
})

test('keeps syntax errors readable for beginners', () => {
  const raw = 'Traceback (most recent call last):\n  File "<exec>", line 1\n    if True print("x")\n           ^^^^\nSyntaxError: expected \':\''
  const cleaned = cleanPythonError(raw)
  assert.match(cleaned, /SyntaxError: expected/)
  assert.match(cleaned, /line 1/)
})

test('drops multi-line internal eval frames from real Pyodide tracebacks', () => {
  const raw = [
    'Traceback (most recent call last):',
    '  File "/lib/python312.zip/_pyodide/_base.py", line 597, in eval_code_async',
    '    await CodeRunner(',
    '        source,',
    '        optimize=optimize,',
    '    )',
    '  File "/lib/python312.zip/_pyodide/_base.py", line 419, in run_async',
    '    coroutine = eval(self.code, globals, locals)',
    '                ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^',
    '  File "<exec>", line 1',
    '    print("oops"',
    '         ^',
    "SyntaxError: '(' was never closed",
  ].join('\n')
  const cleaned = cleanPythonError(raw)
  assert.doesNotMatch(cleaned, /_base\.py|optimize=optimize|source,/)
  assert.match(cleaned, /^File "your code", line 1/)
  assert.match(cleaned, /SyntaxError/)
})