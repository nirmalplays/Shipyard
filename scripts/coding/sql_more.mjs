// More SQL practice on a second database: a college placement cell. Every query has an independent `check` query
// that must return the same rows, so a wrong reference answer fails the import.
import { M, S, T } from '../coding-bank.mjs';
export const sheet = 'sql';

const CAMPUS = `
CREATE TABLE students (id INTEGER PRIMARY KEY, name TEXT NOT NULL, branch TEXT NOT NULL, cgpa REAL NOT NULL, grad_year INTEGER NOT NULL);
CREATE TABLE companies (id INTEGER PRIMARY KEY, name TEXT NOT NULL, sector TEXT NOT NULL);
CREATE TABLE drives (id INTEGER PRIMARY KEY, company_id INTEGER REFERENCES companies(id), role TEXT NOT NULL, ctc_lpa REAL NOT NULL, min_cgpa REAL NOT NULL, held_on TEXT NOT NULL);
CREATE TABLE applications (student_id INTEGER REFERENCES students(id), drive_id INTEGER REFERENCES drives(id), status TEXT NOT NULL);
INSERT INTO students VALUES
 (1,'Aarav','CSE',8.9,2026),(2,'Bhumi','CSE',7.2,2026),(3,'Charan','ECE',8.1,2026),(4,'Dhruv','ME',6.8,2026),
 (5,'Esha','CSE',9.4,2027),(6,'Farhan','ECE',7.9,2026),(7,'Gauri','IT',8.4,2026),(8,'Harsh','IT',6.5,2027),(9,'Isha','ME',7.6,2026),(10,'Jai','CSE',8.0,2026);
INSERT INTO companies VALUES (1,'Northwind Labs','Product'),(2,'Bluefin Systems','Services'),(3,'Kestrel Finance','Fintech'),(4,'Orbit Motors','Core');
INSERT INTO drives VALUES
 (1,1,'SDE Intern',12.0,8.0,'2025-08-10'),(2,2,'Graduate Engineer',4.5,6.0,'2025-08-22'),(3,3,'Backend Developer',18.0,8.5,'2025-09-05'),
 (4,4,'Design Engineer',7.0,7.0,'2025-09-18'),(5,1,'SDE',22.0,8.5,'2025-10-02'),(6,2,'Support Engineer',3.6,6.0,'2025-10-20');
INSERT INTO applications VALUES
 (1,1,'offer'),(1,3,'rejected'),(1,5,'offer'),(2,2,'offer'),(2,6,'rejected'),(3,1,'offer'),(3,4,'rejected'),(4,4,'rejected'),(4,2,'offer'),
 (5,5,'offer'),(5,3,'offer'),(6,2,'rejected'),(6,4,'offer'),(7,1,'rejected'),(7,3,'interview'),(9,4,'offer'),(10,1,'interview'),(10,2,'rejected');
`.trim();
const C = (id, topic, title, difficulty, statement, ref, check, o = {}) => S(id, topic, title, difficulty, statement, ref, { setup: CAMPUS, check, ...o });

export const problems = [
  C('sq-cse-toppers', 'Basics', 'CSE students above 8 CGPA', 'easy', 'List the name and cgpa of CSE students with a cgpa above 8.0, highest first.',
    "SELECT name, cgpa FROM students WHERE branch = 'CSE' AND cgpa > 8.0 ORDER BY cgpa DESC;", "SELECT name, cgpa FROM students WHERE cgpa > 8 AND branch IN ('CSE') ORDER BY cgpa DESC;", { ordered: true }),
  C('sq-branch-count', 'Grouping', 'Students per branch', 'easy', 'Show each branch and how many students it has.',
    'SELECT branch, COUNT(*) FROM students GROUP BY branch;', 'SELECT DISTINCT branch, (SELECT COUNT(*) FROM students t WHERE t.branch = s.branch) FROM students s;'),
  C('sq-avg-cgpa-branch', 'Grouping', 'Average CGPA per branch', 'easy', 'Show each branch and its average cgpa rounded to 2 decimals, best average first.',
    'SELECT branch, ROUND(AVG(cgpa), 2) AS a FROM students GROUP BY branch ORDER BY a DESC;', 'SELECT branch, ROUND(SUM(cgpa) / COUNT(*), 2) AS a FROM students GROUP BY branch ORDER BY a DESC;', { ordered: true }),
  C('sq-placed', 'Joins', 'Who got an offer?', 'easy', 'List the names of students with at least one offer, alphabetically, each once.',
    "SELECT DISTINCT s.name FROM students s JOIN applications a ON a.student_id = s.id WHERE a.status = 'offer' ORDER BY s.name;",
    "SELECT name FROM students WHERE id IN (SELECT student_id FROM applications WHERE status = 'offer') ORDER BY name;", { ordered: true, must_do: true }),
  C('sq-never-applied', 'Joins', 'Never applied', 'easy', 'List the names of students who have not applied to any drive.',
    'SELECT s.name FROM students s LEFT JOIN applications a ON a.student_id = s.id WHERE a.student_id IS NULL;',
    'SELECT name FROM students WHERE NOT EXISTS (SELECT 1 FROM applications WHERE student_id = students.id);'),
  C('sq-offers-per-company', 'Joins', 'Offers per company', 'medium', 'Show each company name and how many offers it made. Include companies with 0 offers. Most offers first, then by name.',
    "SELECT c.name, COUNT(a.student_id) AS n FROM companies c LEFT JOIN drives d ON d.company_id = c.id LEFT JOIN applications a ON a.drive_id = d.id AND a.status = 'offer' GROUP BY c.id ORDER BY n DESC, c.name;",
    "SELECT c.name, (SELECT COUNT(*) FROM applications a JOIN drives d ON d.id = a.drive_id WHERE d.company_id = c.id AND a.status = 'offer') AS n FROM companies c ORDER BY n DESC, c.name;", { ordered: true }),
  C('sq-best-offer', 'Subqueries', 'Best offer per student', 'medium', 'For every student with an offer, show their name and the highest ctc_lpa they were offered. Highest first, then by name.',
    "SELECT s.name, MAX(d.ctc_lpa) AS best FROM students s JOIN applications a ON a.student_id = s.id JOIN drives d ON d.id = a.drive_id WHERE a.status = 'offer' GROUP BY s.id ORDER BY best DESC, s.name;",
    "SELECT s.name, (SELECT MAX(d.ctc_lpa) FROM applications a JOIN drives d ON d.id = a.drive_id WHERE a.student_id = s.id AND a.status = 'offer') AS best FROM students s WHERE best IS NOT NULL ORDER BY best DESC, s.name;", { ordered: true, must_do: true }),
  C('sq-multi-offers', 'Grouping', 'More than one offer', 'medium', 'List the names of students with more than one offer.',
    "SELECT s.name FROM students s JOIN applications a ON a.student_id = s.id WHERE a.status = 'offer' GROUP BY s.id HAVING COUNT(*) > 1;",
    "SELECT name FROM students WHERE (SELECT COUNT(*) FROM applications WHERE student_id = students.id AND status = 'offer') > 1;"),
  C('sq-eligible', 'Joins', 'Eligible but did not apply', 'hard', "For drive 4 (Design Engineer), list the names of 2026 graduates whose cgpa meets the drive's min_cgpa but who did not apply to it.",
    'SELECT s.name FROM students s, drives d WHERE d.id = 4 AND s.grad_year = 2026 AND s.cgpa >= d.min_cgpa AND s.id NOT IN (SELECT student_id FROM applications WHERE drive_id = 4);',
    'SELECT name FROM students WHERE grad_year = 2026 AND cgpa >= (SELECT min_cgpa FROM drives WHERE id = 4) EXCEPT SELECT s.name FROM students s JOIN applications a ON a.student_id = s.id WHERE a.drive_id = 4;'),
  C('sq-placement-rate', 'Grouping', 'Placement rate by branch', 'hard', 'For each branch, show the branch and the percentage of its students with at least one offer, rounded to 1 decimal. Order by the rate, highest first, then branch.',
    "SELECT branch, ROUND(100.0 * SUM(CASE WHEN id IN (SELECT student_id FROM applications WHERE status = 'offer') THEN 1 ELSE 0 END) / COUNT(*), 1) AS rate FROM students GROUP BY branch ORDER BY rate DESC, branch;",
    "SELECT s.branch, ROUND(100.0 * COUNT(DISTINCT o.student_id) / COUNT(DISTINCT s.id), 1) AS rate FROM students s LEFT JOIN (SELECT student_id FROM applications WHERE status = 'offer') o ON o.student_id = s.id GROUP BY s.branch ORDER BY rate DESC, s.branch;", { ordered: true }),
  C('sq-dense-rank-ctc', 'Window Functions', 'Rank drives by package', 'medium', 'List every drive role with its ctc_lpa and a dense rank by ctc_lpa (1 = highest). Order by the rank.',
    'SELECT role, ctc_lpa, DENSE_RANK() OVER (ORDER BY ctc_lpa DESC) AS r FROM drives ORDER BY r;',
    'SELECT role, ctc_lpa, (SELECT COUNT(DISTINCT d2.ctc_lpa) FROM drives d2 WHERE d2.ctc_lpa >= d.ctc_lpa) AS r FROM drives d ORDER BY r;', { ordered: true }),
  C('sq-top-in-branch', 'Window Functions', 'Topper of each branch', 'hard', 'Show the branch, name and cgpa of the highest-cgpa student in each branch (assume no ties). Order by branch.',
    'SELECT branch, name, cgpa FROM (SELECT branch, name, cgpa, ROW_NUMBER() OVER (PARTITION BY branch ORDER BY cgpa DESC) AS rn FROM students) WHERE rn = 1 ORDER BY branch;',
    'SELECT s.branch, s.name, s.cgpa FROM students s WHERE s.cgpa = (SELECT MAX(cgpa) FROM students t WHERE t.branch = s.branch) ORDER BY s.branch;', { ordered: true, must_do: true }),
  C('sq-prev-drive', 'Window Functions', 'Days since the previous drive', 'hard', "For each drive in date order, show its id, held_on, and the number of days since the previous drive (NULL for the first). In SQLite, julianday(date) turns a date into a day number.",
    'SELECT id, held_on, CAST(julianday(held_on) - julianday(LAG(held_on) OVER (ORDER BY held_on)) AS INTEGER) FROM drives ORDER BY held_on;',
    'SELECT d.id, d.held_on, CAST(julianday(d.held_on) - julianday((SELECT MAX(p.held_on) FROM drives p WHERE p.held_on < d.held_on)) AS INTEGER) FROM drives d ORDER BY d.held_on;', { ordered: true }),
  C('sq-case-band', 'CASE', 'CGPA bands', 'medium', "Show each student's name and a band: 'A' for cgpa 8.5 and above, 'B' for 7.5 up to 8.5, 'C' otherwise. Order by name.",
    "SELECT name, CASE WHEN cgpa >= 8.5 THEN 'A' WHEN cgpa >= 7.5 THEN 'B' ELSE 'C' END FROM students ORDER BY name;",
    "SELECT name, 'A' FROM students WHERE cgpa >= 8.5 UNION ALL SELECT name, 'B' FROM students WHERE cgpa >= 7.5 AND cgpa < 8.5 UNION ALL SELECT name, 'C' FROM students WHERE cgpa < 7.5 ORDER BY name;", { ordered: true }),
  C('sq-sector-avg', 'Joins', 'Average package by sector', 'medium', 'Show each company sector and the average ctc_lpa of its drives rounded to 1 decimal, highest first.',
    'SELECT c.sector, ROUND(AVG(d.ctc_lpa), 1) AS a FROM companies c JOIN drives d ON d.company_id = c.id GROUP BY c.sector ORDER BY a DESC;',
    'SELECT sector, ROUND((SELECT AVG(ctc_lpa) FROM drives WHERE company_id IN (SELECT id FROM companies c2 WHERE c2.sector = c.sector)), 1) AS a FROM (SELECT DISTINCT sector FROM companies) c ORDER BY a DESC;', { ordered: true }),
  C('sq-in-pipeline', 'Basics', 'Still interviewing', 'easy', "List the student names and roles where the application status is 'interview'.",
    "SELECT s.name, d.role FROM applications a JOIN students s ON s.id = a.student_id JOIN drives d ON d.id = a.drive_id WHERE a.status = 'interview';",
    "SELECT (SELECT name FROM students WHERE id = a.student_id), (SELECT role FROM drives WHERE id = a.drive_id) FROM applications a WHERE status = 'interview';"),

  M('sq-q-where-having', 'Grouping', 'WHERE vs HAVING', 'easy', 'What is the difference between WHERE and HAVING?',
    ['WHERE filters rows before grouping; HAVING filters groups after', 'They are the same', 'HAVING is faster', 'WHERE only works with joins'], 0, 'Aggregates like COUNT(*) can only be filtered in HAVING because they are computed after grouping.', { must_do: true }),
  M('sq-q-left-join', 'Joins', 'LEFT JOIN', 'easy', 'A LEFT JOIN from students to applications returns:',
    ['Every student, with NULLs where a student has no application', 'Only students with applications', 'Only applications without students', 'Every combination of rows'], 0, 'That is why "LEFT JOIN ... WHERE right.id IS NULL" finds rows with no match.'),
  M('sq-q-null', 'Basics', 'Comparing with NULL', 'medium', 'Which condition finds rows where manager_id is missing?',
    ['manager_id IS NULL', 'manager_id = NULL', "manager_id = ''", 'manager_id == 0'], 0, 'NULL means unknown; = NULL is never true. Use IS NULL / IS NOT NULL.'),
  M('sq-q-index', 'Performance', 'What an index does', 'medium', 'What is the main trade-off of adding an index on a column?',
    ['Faster reads on that column, slower writes and more storage', 'Faster writes, slower reads', 'It removes duplicate rows', 'It sorts the table permanently'], 0, 'Every insert or update must also update the index.'),
  M('sq-q-rank', 'Window Functions', 'RANK vs DENSE_RANK', 'medium', 'Scores are 100, 90, 90, 80. What does RANK() give the 80?',
    ['4', '3', '2', '1'], 0, 'RANK leaves gaps after ties (1, 2, 2, 4). DENSE_RANK does not (1, 2, 2, 3).'),
  M('sq-q-union', 'Set operations', 'UNION vs UNION ALL', 'easy', 'What is the difference between UNION and UNION ALL?',
    ['UNION removes duplicate rows; UNION ALL keeps them', 'UNION ALL removes duplicates', 'UNION only works on one table', 'There is none'], 0, 'UNION ALL is faster when you know there are no duplicates or you want to keep them.'),
  M('sq-q-normal', 'Design', 'Normalisation', 'medium', 'Storing a customer\'s city in every one of their order rows mainly risks:',
    ['Inconsistent data when the city changes in some rows but not others', 'Slower inserts only', 'Running out of IDs', 'Nothing; it is best practice'], 0, 'Normalising keeps each fact in one place: the city lives on the customer row.'),
  M('sq-q-transaction', 'Transactions', 'Why transactions', 'medium', 'Moving money between two accounts uses two UPDATEs. Why wrap them in a transaction?',
    ['So both happen or neither does', 'To make them run in parallel', 'To skip constraints', 'To lock the whole database forever'], 0, 'Atomicity: a crash between the two updates must not lose or create money.'),
  T('sq-t-count-distinct', 'Basics', 'Write the expression', 'easy', 'Write the expression that counts how many different cities appear in the city column of customers (just the expression, not a full query).', ['COUNT(DISTINCT city)'], 'COUNT(DISTINCT col) ignores repeats and NULLs.'),
  T('sq-t-limit', 'Basics', 'Top 3 rows', 'easy', 'Which keyword (used in SQLite, PostgreSQL and MySQL) keeps only the first N rows of a result? Type the keyword.', ['LIMIT'], 'e.g. ORDER BY salary DESC LIMIT 3. SQL Server uses TOP; the standard is FETCH FIRST n ROWS ONLY.'),
];
