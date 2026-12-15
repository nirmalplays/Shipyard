// Testing.
import { M, T } from '../coding-bank.mjs';
export const sheet = 'testing';
export const meta = { title: 'Testing', blurb: 'Unit, integration and end-to-end tests, mocks, coverage and writing tests that help.', skill_topic: 'testing', sort: 45 };

export const problems = [
  M('te-q-pyramid', 'Strategy', 'The testing pyramid', 'easy', 'The testing pyramid suggests having:',
    ['Many fast unit tests, fewer integration tests, and a few end-to-end tests', 'Mostly end-to-end tests', 'Only manual testing', 'Equal numbers of each'], 0, '', { must_do: true }),
  M('te-q-unit-integration', 'Strategy', 'Unit vs integration', 'easy', 'An integration test differs from a unit test in that it:',
    ['Checks several parts working together, like code plus a real database', 'Is always slower than an hour', 'Never uses assertions', 'Only tests the UI'], 0, ''),
  M('te-q-mock', 'Mocks', 'Why mock?', 'medium', 'Why replace a payment API with a mock in unit tests?',
    ['Tests stay fast, free and repeatable, and you can simulate failures', 'Mocks find more bugs than real calls', 'Payment APIs forbid testing', 'Mocks make production faster'], 0, 'Still have a few integration tests against a sandbox so the mock does not drift from reality.'),
  M('te-q-coverage', 'Coverage', '100% coverage', 'medium', 'Does 100% line coverage mean the code has no bugs?',
    ['No: lines can run without their results being checked, and missing cases are not covered', 'Yes', 'Only for TypeScript', 'Only if tests are fast'], 0, ''),
  M('te-q-aaa', 'Writing tests', 'Arrange, Act, Assert', 'easy', 'What does the Arrange-Act-Assert structure describe?',
    ['Set up data, run the code under test, check the result', 'Three kinds of test files', 'Three test environments', 'Writing tests after deploying'], 0, ''),
  M('te-q-tdd', 'Practices', 'TDD', 'medium', 'In test-driven development, what comes first?',
    ['A failing test for the next small behaviour', 'The full implementation', 'Deploying', 'Documentation'], 0, 'Red, green, refactor.'),
  M('te-q-e2e', 'Strategy', 'End-to-end tests', 'medium', 'What is the main cost of end-to-end tests?',
    ['They are slower and more brittle, and failures are harder to pinpoint', 'They cannot find real bugs', 'They need no setup', 'They replace monitoring'], 0, ''),
  M('te-q-edge', 'Writing tests', 'Edge cases', 'easy', 'For a function that splits a list into pages, which input is most worth adding as a test?',
    ['An empty list and a list whose length is an exact multiple of the page size', 'A list of 3 items only', 'The same list twice', 'A very long variable name'], 0, ''),
  M('te-q-regression', 'Practices', 'Regression tests', 'easy', 'When you fix a bug, what should you add?',
    ['A test that fails without the fix and passes with it', 'Nothing', 'A comment saying it is fixed', 'A new feature'], 0, ''),
  T('te-t-expect', 'Writing tests', 'Write an assertion', 'easy', 'Using Jest or Vitest, write the assertion that sum(2, 3) equals 5.', ['expect(sum(2, 3)).toBe(5)', 'expect(sum(2, 3)).toBe(5);', 'expect(sum(2,3)).toBe(5)', 'expect(sum(2, 3)).toEqual(5)', 'expect(sum(2,3)).toEqual(5)'], 'toBe compares with Object.is; use toEqual for objects and arrays.'),
];
