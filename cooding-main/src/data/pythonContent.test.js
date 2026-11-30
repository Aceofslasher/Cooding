import test from 'node:test'
import assert from 'node:assert/strict'
import { lessons, lessonQuizzes, practiceExercises } from './learningContent.js'
import { pythonLessons, pythonQuizzes } from './pythonLessons.js'
import { pythonExercises } from './pythonExercises.js'
import { languageForFileName, sanitizeFileName, starterContentFor, normalizePlaygroundFiles } from '../utils/playgroundFiles.js'

test('ships 37 python lessons with the required beginner, intermediate, and advanced split', () => {
  assert.equal(pythonLessons.length, 37)
  const count = (level) => pythonLessons.filter((lesson) => lesson.level === level).length
  assert.equal(count('Beginner'), 15)
  assert.equal(count('Intermediate'), 13)
  assert.equal(count('Advanced'), 9)
})

test('every python lesson is complete and has a quiz', () => {
  const ids = new Set()
  for (const lesson of pythonLessons) {
    assert.ok(lesson.id && !ids.has(lesson.id), `duplicate or missing id: ${lesson.id}`)
    ids.add(lesson.id)
    for (const field of ['title', 'description', 'objective', 'explanation', 'syntax', 'example', 'starterCode', 'expectedOutput', 'hint', 'referenceUrl']) {
      assert.ok(typeof lesson[field] === 'string' && lesson[field].trim(), `${lesson.id} is missing ${field}`)
    }
    assert.equal(lesson.language, 'python')
    assert.ok(Array.isArray(lesson.commonMistakes) && lesson.commonMistakes.length >= 2, `${lesson.id} needs common mistakes`)
    assert.ok(lesson.referenceUrl.startsWith('https://www.w3schools.com/python/'), `${lesson.id} should reference W3Schools Python`)
    const quiz = pythonQuizzes[lesson.id]
    assert.ok(quiz, `${lesson.id} is missing a quiz`)
    assert.equal(quiz.choices.length, 3)
    assert.ok(quiz.answer >= 0 && quiz.answer < quiz.choices.length)
  }
})

test('python lessons and quizzes are merged into the shared catalogs', () => {
  for (const lesson of pythonLessons) {
    assert.ok(lessons.some((entry) => entry.id === lesson.id), `${lesson.id} missing from lessons`)
    assert.ok(lessonQuizzes[lesson.id], `${lesson.id} missing from lessonQuizzes`)
  }
  assert.equal(Object.keys(pythonQuizzes).length, 37)
})

test('ships 19 python exercises across all three difficulties', () => {
  assert.equal(pythonExercises.length, 19)
  const count = (difficulty) => pythonExercises.filter((exercise) => exercise.difficulty === difficulty).length
  assert.equal(count('Easy'), 7)
  assert.equal(count('Medium'), 7)
  assert.equal(count('Hard'), 5)
  const ids = new Set()
  for (const exercise of pythonExercises) {
    assert.ok(exercise.id && !ids.has(exercise.id), `duplicate or missing id: ${exercise.id}`)
    ids.add(exercise.id)
    for (const field of ['title', 'prompt', 'instructions', 'starterCode', 'expectedOutput', 'hint', 'explanation', 'solution', 'solutionExplanation']) {
      assert.ok(typeof exercise[field] === 'string' && exercise[field].trim(), `${exercise.id} is missing ${field}`)
    }
    assert.equal(exercise.language, 'python')
    assert.ok(Array.isArray(exercise.testCases) && exercise.testCases.length > 0, `${exercise.id} needs test cases`)
    assert.ok(Array.isArray(exercise.hints) && exercise.hints.length > 0, `${exercise.id} needs hints`)
    assert.ok(practiceExercises.some((entry) => entry.id === exercise.id), `${exercise.id} missing from practiceExercises`)
  }
})

test('playground understands .py files', () => {
  assert.equal(languageForFileName('main.py'), 'python')
  assert.equal(sanitizeFileName('hello', 'python'), 'hello.py')
  assert.equal(sanitizeFileName('notes.py'), 'notes.py')
  assert.match(starterContentFor('main.py', 'python'), /print\("Hello from main\.py"\)/)
  const normalized = normalizePlaygroundFiles([{ name: 'main.py', content: 'print(1)' }])
  assert.equal(normalized[0].language, 'python')
})
