-- Users (linked to Supabase's built-in login table)
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  email text not null,
  role text not null check (role in ('teacher', 'student'))
);

create table assessments (
  id bigint generated always as identity primary key,
  title text not null,
  type text not null check (type in ('exam', 'homework')),
  time_limit int,            -- minutes; empty = no limit
  start_at timestamptz,
  due_at timestamptz,
  layout text not null default 'single_page'
    check (layout in ('single_page', 'one_per_page')),
  free_navigation boolean not null default true,
  attachment_path text,      -- optional PDF/image in the assessment-files bucket
  review_released boolean not null default false   -- students can see the correction
);

create table questions (
  id bigint generated always as identity primary key,
  assessment_id bigint not null references assessments(id) on delete cascade,
  text text not null,
  type text not null check (type in ('mcq', 'multi', 'numeric', 'photo')),
  correct_number numeric,
  tolerance numeric default 0,
  points numeric not null default 1,  -- maximum points for this question
  image text,                         -- SVG code or 'storage:<path>' (optional)
  explanation text                    -- shown in the correction (optional)
);

create table choices (
  id bigint generated always as identity primary key,
  question_id bigint not null references questions(id) on delete cascade,
  text text not null,
  is_correct boolean not null default false,
  image text                          -- SVG code (optional)
);

create table assignments (
  user_id uuid references profiles(id) on delete cascade,
  assessment_id bigint references assessments(id) on delete cascade,
  primary key (user_id, assessment_id)
);

create table submissions (
  id bigint generated always as identity primary key,
  assessment_id bigint not null references assessments(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  started_at timestamptz default now(),
  submitted_at timestamptz,
  status text not null default 'in_progress'
    check (status in ('in_progress', 'submitted', 'graded')),
  grade numeric,
  grade_released boolean not null default false,
  timer_used boolean not null default true,
  unique (assessment_id, user_id)
);

create table answers (
  id bigint generated always as identity primary key,
  submission_id bigint not null references submissions(id) on delete cascade,
  question_id bigint not null references questions(id) on delete cascade,
  choice_id bigint references choices(id),
  choice_ids bigint[],                -- picked choices for 'multi' questions
  number_value numeric,
  photo_url text,                     -- (older single photo)
  photo_urls text[],                  -- all photos of a photo answer
  is_flagged boolean not null default false,
  points numeric,
  overridden boolean not null default false,
  teacher_file text,                  -- teacher's uploaded correction (corrections bucket)
  teacher_comment text,               -- teacher's comment for the student
  unique (submission_id, question_id)
);