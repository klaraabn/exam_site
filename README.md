# Exam Site

A Moodle-like platform for online exams and homework, which I built for my private tutoring students.

**Live:** https://exam-site-lb.netlify.app

## Features

**Teacher**
- Create exams and homework with a time limit, start and due dates, a layout (all questions on one page, or one per page) and free or sequential navigation
- Edit an assessment's settings at any time
- Attach a PDF or image, such as a homework sheet; students can only open it after they start
- Import a whole set of questions generated with AI (JSON), including SVG diagrams in questions and in choices
- Add questions of three kinds: multiple choice and numeric (both auto-graded, numeric with a tolerance) and photo upload (graded by hand), each worth its own number of points
- Choose which students can see each assessment
- See every student's answers and photos on a results page, change any question's points, and release grades when they are ready

**Student**
- Logs in with a personal account and sees only the assessments assigned to them, only while they are open
- Has a timer that submits automatically when time runs out (optional for homework)
- Can flag questions, and every answer is saved automatically, so a refresh loses nothing
- Takes a photo of handwritten work with the phone camera, or picks one from the gallery
- Sees the grade once the teacher releases it

## Tech stack

- **Frontend:** React + Vite
- **Backend:** Supabase (PostgreSQL, Auth, Storage, Row Level Security, SQL functions)
- **Hosting:** Netlify, which deploys every push to `main` automatically and builds a preview for each pull request
- **Workflow:** Git, with one feature branch and pull request per feature

## Security

- **Row Level Security** on every table: students can only read their own data and the assessments assigned to them
- **Hidden answer key:** students get questions through a `security definer` function that never returns the correct answers
- **Server-side grading:** submissions are graded inside the database, so correct answers never reach the browser
- **Deadlines enforced in the database:** answers sent after the time limit or due date are rejected
- **Private storage:** photos and attachments are opened through temporary signed links, never public URLs

## Database

The database has 7 tables: `profiles`, `assessments`, `questions`, `choices`, `assignments`, `submissions` and `answers`.
The [`supabase/`](supabase/) folder holds the schema, policies, functions and storage rules.

## Run locally

```bash
git clone https://github.com/klaraabn/exam_site.git
cd exam_site
npm install
```

Create a `.env.local` file:

```
VITE_SUPABASE_URL=your-project-url
VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
```

Run the SQL files from `supabase/` in your Supabase project, in this order:
`schema.sql`, `policies.sql`, `exam-functions.sql`, `grading.sql`, `storage.sql`, `attachments.sql`, `diagrams.sql`

Then start the app:

```bash
npm run dev
```

## Screenshots

| Teacher dashboard | Student dashboard | Results |
|---|---|---|
| ![Teacher dashboard](docs/teacher.png) | ![Student dashboard](docs/student.png) | ![Results](docs/results.png) |

## Next steps

- Create student accounts from the site
- Several photos per question
- Password reset for students
