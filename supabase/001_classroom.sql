-- Apply once to a new Supabase project with the SQL editor or migrations.
begin;
create schema if not exists classroom_private;
revoke all on schema classroom_private from public,anon,authenticated;
create table classroom_private.revision(singleton boolean primary key default true check(singleton), revision bigint not null default 0);
insert into classroom_private.revision default values;
create table public.profiles (
  payload jsonb not null,
  id uuid generated always as ((payload->>'id')::uuid) stored primary key,
  check (payload->>'role' in ('admin','teacher','student'))
);
alter table public.profiles enable row level security;
revoke all on public.profiles from public, anon, authenticated;

create table public.teachers (
  payload jsonb not null,
  id uuid generated always as ((payload->>'id')::uuid) stored primary key,
  foreign key (id) references public.profiles(id) deferrable initially deferred
);
alter table public.teachers enable row level security;
revoke all on public.teachers from public, anon, authenticated;

create table public.students (
  payload jsonb not null,
  id uuid generated always as ((payload->>'id')::uuid) stored primary key,
  "profile_id" uuid generated always as (nullif(payload->>'profile','')::uuid) stored references public.profiles(id) deferrable initially deferred
);
alter table public.students enable row level security;
revoke all on public.students from public, anon, authenticated;
create index on public.students ("profile_id");
create table public.academic_years (
  payload jsonb not null,
  id uuid generated always as ((payload->>'id')::uuid) stored primary key
);
alter table public.academic_years enable row level security;
revoke all on public.academic_years from public, anon, authenticated;

create table public.semesters (
  payload jsonb not null,
  id uuid generated always as ((payload->>'id')::uuid) stored primary key,
  "year_id" uuid generated always as (nullif(payload->>'year','')::uuid) stored references public.academic_years(id) deferrable initially deferred
);
alter table public.semesters enable row level security;
revoke all on public.semesters from public, anon, authenticated;
create index on public.semesters ("year_id");
create table public.classrooms (
  payload jsonb not null,
  id uuid generated always as ((payload->>'id')::uuid) stored primary key,
  "term_id" uuid generated always as (nullif(payload->>'term','')::uuid) stored references public.semesters(id) deferrable initially deferred
);
alter table public.classrooms enable row level security;
revoke all on public.classrooms from public, anon, authenticated;
create index on public.classrooms ("term_id");
create table public.classroom_teachers (
  payload jsonb not null,
  id uuid generated always as ((payload->>'id')::uuid) stored primary key,
  "teacher_id" uuid generated always as (nullif(payload->>'teacher','')::uuid) stored references public.profiles(id) deferrable initially deferred,
  "room_id" uuid generated always as (nullif(payload->>'room','')::uuid) stored references public.classrooms(id) deferrable initially deferred
);
alter table public.classroom_teachers enable row level security;
revoke all on public.classroom_teachers from public, anon, authenticated;
create index on public.classroom_teachers ("teacher_id");
create index on public.classroom_teachers ("room_id");
create table public.student_enrollments (
  payload jsonb not null,
  id uuid generated always as ((payload->>'id')::uuid) stored primary key,
  "term_id" uuid generated always as (nullif(payload->>'term','')::uuid) stored references public.semesters(id) deferrable initially deferred,
  "room_id" uuid generated always as (nullif(payload->>'room','')::uuid) stored references public.classrooms(id) deferrable initially deferred,
  "student_id" uuid generated always as (nullif(payload->>'student','')::uuid) stored references public.students(id) deferrable initially deferred
);
alter table public.student_enrollments enable row level security;
revoke all on public.student_enrollments from public, anon, authenticated;
create index on public.student_enrollments ("term_id");
create index on public.student_enrollments ("room_id");
create index on public.student_enrollments ("student_id");
create table public.announcements (
  payload jsonb not null,
  id uuid generated always as ((payload->>'id')::uuid) stored primary key,
  "term_id" uuid generated always as (nullif(payload->>'term','')::uuid) stored references public.semesters(id) deferrable initially deferred,
  "room_id" uuid generated always as (nullif(payload->>'room','')::uuid) stored references public.classrooms(id) deferrable initially deferred
);
alter table public.announcements enable row level security;
revoke all on public.announcements from public, anon, authenticated;
create index on public.announcements ("term_id");
create index on public.announcements ("room_id");
create table public.assignments (
  payload jsonb not null,
  id uuid generated always as ((payload->>'id')::uuid) stored primary key,
  "term_id" uuid generated always as (nullif(payload->>'term','')::uuid) stored references public.semesters(id) deferrable initially deferred
);
alter table public.assignments enable row level security;
revoke all on public.assignments from public, anon, authenticated;
create index on public.assignments ("term_id");
create table public.assignment_classrooms (
  payload jsonb not null,
  id uuid generated always as ((payload->>'id')::uuid) stored primary key,
  "assignment_id" uuid generated always as (nullif(payload->>'assignment','')::uuid) stored references public.assignments(id) deferrable initially deferred,
  "room_id" uuid generated always as (nullif(payload->>'room','')::uuid) stored references public.classrooms(id) deferrable initially deferred
);
alter table public.assignment_classrooms enable row level security;
revoke all on public.assignment_classrooms from public, anon, authenticated;
create index on public.assignment_classrooms ("assignment_id");
create index on public.assignment_classrooms ("room_id");
create table public.research_groups (
  payload jsonb not null,
  id uuid generated always as ((payload->>'id')::uuid) stored primary key,
  "term_id" uuid generated always as (nullif(payload->>'term','')::uuid) stored references public.semesters(id) deferrable initially deferred,
  "room_id" uuid generated always as (nullif(payload->>'room','')::uuid) stored references public.classrooms(id) deferrable initially deferred
);
alter table public.research_groups enable row level security;
revoke all on public.research_groups from public, anon, authenticated;
create index on public.research_groups ("term_id");
create index on public.research_groups ("room_id");
create table public.group_members (
  payload jsonb not null,
  id uuid generated always as ((payload->>'id')::uuid) stored primary key,
  "group_id" uuid generated always as (nullif(payload->>'group','')::uuid) stored references public.research_groups(id) deferrable initially deferred,
  "enrollment_id" uuid generated always as (nullif(payload->>'enrollment','')::uuid) stored references public.student_enrollments(id) deferrable initially deferred
);
alter table public.group_members enable row level security;
revoke all on public.group_members from public, anon, authenticated;
create index on public.group_members ("group_id");
create index on public.group_members ("enrollment_id");
create table public.research_projects (
  payload jsonb not null,
  id uuid generated always as ((payload->>'id')::uuid) stored primary key,
  "group_id" uuid generated always as (nullif(payload->>'group','')::uuid) stored references public.research_groups(id) deferrable initially deferred
);
alter table public.research_projects enable row level security;
revoke all on public.research_projects from public, anon, authenticated;
create index on public.research_projects ("group_id");
create table public.milestones (
  payload jsonb not null,
  id uuid generated always as ((payload->>'id')::uuid) stored primary key,
  "group_id" uuid generated always as (nullif(payload->>'group','')::uuid) stored references public.research_groups(id) deferrable initially deferred
);
alter table public.milestones enable row level security;
revoke all on public.milestones from public, anon, authenticated;
create index on public.milestones ("group_id");
create table public.submissions (
  payload jsonb not null,
  id uuid generated always as ((payload->>'id')::uuid) stored primary key,
  "assignment_id" uuid generated always as (nullif(payload->>'assignment','')::uuid) stored references public.assignments(id) deferrable initially deferred,
  "room_id" uuid generated always as (nullif(payload->>'room','')::uuid) stored references public.classrooms(id) deferrable initially deferred,
  "enrollment_id" uuid generated always as (nullif(payload->>'enrollment','')::uuid) stored references public.student_enrollments(id) deferrable initially deferred,
  "group_id" uuid generated always as (nullif(payload->>'group','')::uuid) stored references public.research_groups(id) deferrable initially deferred
);
alter table public.submissions enable row level security;
revoke all on public.submissions from public, anon, authenticated;
create index on public.submissions ("assignment_id");
create index on public.submissions ("room_id");
create index on public.submissions ("enrollment_id");
create index on public.submissions ("group_id");
create table public.submission_versions (
  payload jsonb not null,
  id uuid generated always as ((payload->>'id')::uuid) stored primary key,
  "submission_id" uuid generated always as (nullif(payload->>'submission','')::uuid) stored references public.submissions(id) deferrable initially deferred
);
alter table public.submission_versions enable row level security;
revoke all on public.submission_versions from public, anon, authenticated;
create index on public.submission_versions ("submission_id");
create table public.grades (
  payload jsonb not null,
  id uuid generated always as ((payload->>'id')::uuid) stored primary key,
  "submission_id" uuid generated always as (nullif(payload->>'submission','')::uuid) stored references public.submissions(id) deferrable initially deferred,
  "enrollment_id" uuid generated always as (nullif(payload->>'enrollment','')::uuid) stored references public.student_enrollments(id) deferrable initially deferred
);
alter table public.grades enable row level security;
revoke all on public.grades from public, anon, authenticated;
create index on public.grades ("submission_id");
create index on public.grades ("enrollment_id");
create table public.feedback (
  payload jsonb not null,
  id uuid generated always as ((payload->>'id')::uuid) stored primary key,
  "submission_id" uuid generated always as (nullif(payload->>'submission','')::uuid) stored references public.submissions(id) deferrable initially deferred,
  "enrollment_id" uuid generated always as (nullif(payload->>'enrollment','')::uuid) stored references public.student_enrollments(id) deferrable initially deferred
);
alter table public.feedback enable row level security;
revoke all on public.feedback from public, anon, authenticated;
create index on public.feedback ("submission_id");
create index on public.feedback ("enrollment_id");
create table public.import_batches (
  payload jsonb not null,
  id uuid generated always as ((payload->>'id')::uuid) stored primary key,
  "term_id" uuid generated always as (nullif(payload->>'term','')::uuid) stored references public.semesters(id) deferrable initially deferred,
  "actor_id" uuid generated always as (nullif(payload->>'actor','')::uuid) stored references public.profiles(id) deferrable initially deferred
);
alter table public.import_batches enable row level security;
revoke all on public.import_batches from public, anon, authenticated;
create index on public.import_batches ("term_id");
create index on public.import_batches ("actor_id");
create table public.import_errors (
  payload jsonb not null,
  id uuid generated always as ((payload->>'id')::uuid) stored primary key,
  "batch_id" uuid generated always as (nullif(payload->>'batch','')::uuid) stored references public.import_batches(id) deferrable initially deferred
);
alter table public.import_errors enable row level security;
revoke all on public.import_errors from public, anon, authenticated;
create index on public.import_errors ("batch_id");
create table public.notifications (
  payload jsonb not null,
  id uuid generated always as ((payload->>'id')::uuid) stored primary key,
  "profile_id" uuid generated always as (nullif(payload->>'profile','')::uuid) stored references public.profiles(id) deferrable initially deferred
);
alter table public.notifications enable row level security;
revoke all on public.notifications from public, anon, authenticated;
create index on public.notifications ("profile_id");
create table public.audit_logs (
  payload jsonb not null,
  id uuid generated always as ((payload->>'id')::uuid) stored primary key
);
alter table public.audit_logs enable row level security;
revoke all on public.audit_logs from public, anon, authenticated;

create table public.school_settings (
  payload jsonb not null,
  id uuid generated always as ((payload->>'id')::uuid) stored primary key
);
alter table public.school_settings enable row level security;
revoke all on public.school_settings from public, anon, authenticated;

grant select on public.school_settings to service_role;
create unique index student_code on public.students ((payload->>'code'));
create unique index linked_account on public.students(profile_id) where profile_id is not null;
create unique index school_year on public.academic_years ((payload->>'year'));
create unique index current_year on public.academic_years ((payload->>'current')) where payload->>'current'='true';
create unique index semester_name on public.semesters(year_id,(payload->>'name'));
create unique index unique_room on public.classrooms(term_id,(payload->>'name')) where payload->>'deleted_at' is null;
create unique index one_enrollment on public.student_enrollments(term_id,student_id);
create unique index seat_number on public.student_enrollments(room_id,(payload->>'number')) where payload->>'deleted_at' is null;
create unique index teacher_assignment on public.classroom_teachers(teacher_id,room_id);
create unique index task_room on public.assignment_classrooms(assignment_id,room_id);
create unique index member_group on public.group_members(group_id,enrollment_id);
create unique index submission_identity on public.submissions(assignment_id,coalesce(group_id,enrollment_id));
create unique index version_number on public.submission_versions(submission_id,(payload->>'version'));
create unique index grade_identity on public.grades(submission_id,coalesce(enrollment_id,'00000000-0000-0000-0000-000000000000'::uuid));
create index audit_time on public.audit_logs ((payload->>'at'));

-- Database access belongs to the verified Next.js API. RLS denies direct client reads and writes.
create function classroom_private.tables() returns text[] language sql immutable set search_path='' as $$
 select array['profiles','teachers','students','academic_years','semesters','classrooms','classroom_teachers','student_enrollments','announcements','assignments','assignment_classrooms','research_groups','group_members','research_projects','milestones','submissions','submission_versions','grades','feedback','import_batches','import_errors','notifications','audit_logs','school_settings' ]::text[]
$$;
create function public.classroom_snapshot() returns jsonb language plpgsql security definer set search_path='' as $$
declare t text; rows jsonb; state jsonb:='{}'; rev bigint;
begin
 select revision into rev from classroom_private.revision for share;
 foreach t in array classroom_private.tables() loop
 execute format('select coalesce(jsonb_agg(payload), ''[]''::jsonb) from public.%I',t) into rows;
 state:=state||jsonb_build_object(t,rows);
 end loop;
 return jsonb_build_object('revision',rev,'db',state);
end $$;
create function public.classroom_commit(expected bigint, changes jsonb) returns boolean language plpgsql security definer set search_path='' as $$
declare t text; rec jsonb; current_rev bigint;
begin
 select revision into current_rev from classroom_private.revision for update;
 if current_rev<>expected then return false; end if;
 -- Release the previous current-year key before an earlier row is made current.
 update public.academic_years set payload=jsonb_set(payload,'{current}','false')
 where payload->>'current'='true' and id in
 (select (v->>'id')::uuid from jsonb_array_elements(coalesce(changes->'academic_years'->'save','[]'::jsonb)) v where v->>'current'='false');
 foreach t in array classroom_private.tables() loop
 for rec in select value from jsonb_array_elements(coalesce(changes->t->'remove','[]'::jsonb)) loop
 execute format('delete from public.%I where id=$1',t) using (rec#>>'{}')::uuid;
 end loop;
 for rec in select value from jsonb_array_elements(coalesce(changes->t->'save','[]'::jsonb)) loop
 execute format('insert into public.%I(payload) values ($1) on conflict(id) do update set payload=excluded.payload',t) using rec;
 end loop;
 end loop;
 update classroom_private.revision set revision=revision+1 where singleton;
 return true;
end $$;
revoke all on function public.classroom_snapshot(),public.classroom_commit(bigint,jsonb) from public,anon,authenticated;
grant execute on function public.classroom_snapshot(),public.classroom_commit(bigint,jsonb) to service_role;
create function classroom_private.new_profile() returns trigger language plpgsql security definer set search_path='' as $$
begin
 update classroom_private.revision set revision=revision+1 where singleton;
 insert into public.profiles(payload) values(jsonb_build_object('id',new.id,'name',coalesce(nullif(new.raw_user_meta_data->>'display_name',''),'สมาชิกโรงเรียน'),'role','student'));
 return new;
end $$;
create trigger classroom_register after insert on auth.users for each row execute function classroom_private.new_profile();
insert into public.profiles(payload)
select jsonb_build_object('id',id,'name','สมาชิกโรงเรียน','role','student') from auth.users;
insert into public.school_settings(payload) values(jsonb_build_object('id',gen_random_uuid(),'name','IS Classroom','school','ห้องเรียนอิสระศึกษา','subject','Independent Study','retention',30));
commit;

