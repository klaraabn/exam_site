# Exam Site – Features

## Teacher
- Create an exam: title, time limit, start/end date
- Add questions manually, or import a set generated with Claude
- Question types: MCQ, numeric (auto-graded), photo upload (graded by me)
- Choose which students can see each exam
- View each student's full submission (answers + photos) and grade
- Override any auto-grade
- Grade photo answers manually, then release grades to the student
- Create an assessment: exam or homework, with title, time limit, start date and due date
- Choose the layout: all questions on one page, or one question per page
- Choose navigation: free (go back and forth) or sequential (no going back)

## Student
- Log in with their own account
- See only the exams assigned to them, and open them only during the allowed time
- Answer questions with a visible timer
- Flag questions to come back to
- Upload photos for homework-style questions
- Progress auto-saves; the exam closes and submits when time runs out
- See their grade once the teacher releases it
- For homework: choose whether to use the timer or work without one

## Decisions
- Time limit: set by the teacher per exam
- MCQ: no penalty for wrong answers
- Numeric answers: correct if within a tolerance set per question by the teacher (default 0 = exact)
- Accounts: the teacher creates student accounts (no public sign-up)
- Exam: the timer is always on. Homework: the timer is optional (the student's choice), but the due date still applies.
- Homework: progress auto-saves; the student can leave and come back until the due date, then it submits automatically
- Sequential navigation only applies to one-question-per-page

## Database

### User
- id
- name
- email
- role (teacher / student)

### Assessment
- id
- title
- type (exam / homework)
- time_limit (minutes)
- start_at
- due_at

### Question
- id
- assessment_id → Assessment
- text
- type (mcq / numeric / photo)
- correct_number (numeric only)
- tolerance (numeric only)

### Choice
- id
- question_id → Question
- text
- is_correct

### Assignment
- user_id → User
- assessment_id → Assessment

### Submission
- id
- assessment_id → Assessment
- user_id → User
- started_at
- submitted_at
- status (in_progress / submitted / graded)
- grade
- grade_released
- timer_used

### Answer
- id
- submission_id → Submission
- question_id → Question
- choice_id → Choice (mcq only)
- number_value (numeric only)
- photo_url (photo only)
- is_flagged
- points
- overridden