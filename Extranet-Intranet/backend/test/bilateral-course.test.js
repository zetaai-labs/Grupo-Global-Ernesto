import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { courseSchema } from '../src/controllers/courses.controller.js'
import { bilateralCourses } from '../database/content/bilateralCourse.js'

describe('Bilateral knowledge course content', () => {
  it('has three valid courses (es, en, ar) with 6 lessons and 18 questions each', () => {
    assert.deepEqual(bilateralCourses.map((course) => course.language), ['es', 'en', 'ar'])
    assert.equal(new Set(bilateralCourses.map((course) => course.title)).size, 3, 'titles are unique')
    for (const { language, ...course } of bilateralCourses) {
      const parsed = courseSchema.safeParse(course)
      assert.ok(parsed.success, `${language}: ${parsed.error?.issues?.[0]?.message}`)
      assert.equal(course.access_tier, 'EVERYONE', 'open on the Intranet and the Extranet')
      assert.equal(course.lessons.length, 6)
      assert.equal(course.quiz.length, 18)
      for (const item of course.quiz) assert.equal(item.options.length, 3)
    }
    // The correct answers match across the three languages.
    const answers = bilateralCourses.map((course) => course.quiz.map((item) => item.answer).join(''))
    assert.equal(new Set(answers).size, 1)
    // The Arabic is clean text, not the broken letters of the PDF's text layer.
    const arabic = JSON.stringify(bilateralCourses[2])
    for (const broken of ['اإل', 'عىل', 'إىل', 'األ']) assert.equal(arabic.includes(broken), false, broken)
  })
})
