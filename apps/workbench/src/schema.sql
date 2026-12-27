PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('admin','operator','reviewer')), active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),expires_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY AUTOINCREMENT,actor_id TEXT NOT NULL,action TEXT NOT NULL,entity TEXT NOT NULL,entity_id TEXT NOT NULL,detail TEXT NOT NULL DEFAULT '{}',created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS brands(id TEXT PRIMARY KEY,name TEXT NOT NULL,parent_id TEXT REFERENCES brands(id),website TEXT NOT NULL DEFAULT '',aliases TEXT NOT NULL DEFAULT '[]',description TEXT NOT NULL DEFAULT '',competitors TEXT NOT NULL DEFAULT '[]',updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS website_diagnostics(
 id TEXT PRIMARY KEY, brand_id TEXT REFERENCES brands(id), url TEXT NOT NULL,
 final_url TEXT NOT NULL DEFAULT '', title TEXT NOT NULL DEFAULT '',
 state TEXT NOT NULL CHECK(state IN ('running','succeeded','failed')),
 score INTEGER CHECK(score BETWEEN 0 AND 100), rule_version TEXT NOT NULL,
 result_json TEXT, error TEXT NOT NULL DEFAULT '',
 created_by TEXT NOT NULL REFERENCES users(id), created_at TEXT NOT NULL, finished_at TEXT
);
CREATE INDEX IF NOT EXISTS website_diagnostics_brand_url ON website_diagnostics(brand_id,url,created_at);
CREATE TABLE IF NOT EXISTS facts(id TEXT PRIMARY KEY,brand_id TEXT NOT NULL REFERENCES brands(id),current_version INTEGER NOT NULL DEFAULT 1,created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS fact_versions(fact_id TEXT NOT NULL REFERENCES facts(id),version INTEGER NOT NULL,statement TEXT NOT NULL,source_url TEXT NOT NULL DEFAULT '',excerpt TEXT NOT NULL DEFAULT '',source_type TEXT NOT NULL DEFAULT 'unknown',verification TEXT NOT NULL CHECK(verification IN ('pending','verified','expired','rejected')),public_allowed INTEGER NOT NULL DEFAULT 0,reviewer_id TEXT REFERENCES users(id),created_at TEXT NOT NULL,PRIMARY KEY(fact_id,version));
CREATE TABLE IF NOT EXISTS questions(id TEXT PRIMARY KEY,brand_id TEXT NOT NULL REFERENCES brands(id),current_version INTEGER NOT NULL DEFAULT 1,created_at TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN ('candidate','active','disabled')));
CREATE TABLE IF NOT EXISTS question_versions(question_id TEXT NOT NULL REFERENCES questions(id),version INTEGER NOT NULL,text TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN ('natural','brand','comparison','information')),audience TEXT NOT NULL DEFAULT '',stage TEXT NOT NULL DEFAULT '',theme TEXT NOT NULL DEFAULT '',priority TEXT NOT NULL DEFAULT 'medium',origin TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL,PRIMARY KEY(question_id,version));
CREATE TABLE IF NOT EXISTS imports(id TEXT PRIMARY KEY,digest TEXT UNIQUE NOT NULL,summary TEXT NOT NULL,created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS tasks(id TEXT PRIMARY KEY,kind TEXT NOT NULL,title TEXT NOT NULL,business_ref TEXT NOT NULL DEFAULT '',input_json TEXT NOT NULL DEFAULT '{}',mode TEXT NOT NULL DEFAULT 'manual',state TEXT NOT NULL,assignee_id TEXT REFERENCES users(id),due_at TEXT NOT NULL,idem_key TEXT UNIQUE NOT NULL,created_by TEXT NOT NULL REFERENCES users(id),created_at TEXT NOT NULL,updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS task_queue_removals(task_id TEXT PRIMARY KEY REFERENCES tasks(id));
CREATE TABLE IF NOT EXISTS attempts(id TEXT PRIMARY KEY,task_id TEXT NOT NULL REFERENCES tasks(id),actor_id TEXT NOT NULL REFERENCES users(id),status TEXT NOT NULL,output_json TEXT NOT NULL,created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_tasks_state_due ON tasks(state,due_at);
CREATE INDEX IF NOT EXISTS idx_draft_question ON tasks(json_extract(input_json,'$.question_id')) WHERE kind='draft';
CREATE INDEX IF NOT EXISTS idx_audit_time ON audit(created_at);
CREATE TABLE IF NOT EXISTS batches(id TEXT PRIMARY KEY,title TEXT NOT NULL,brand_id TEXT NOT NULL REFERENCES brands(id),kind TEXT NOT NULL DEFAULT 'baseline',created_by TEXT NOT NULL REFERENCES users(id),created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS answers(id TEXT PRIMARY KEY,task_id TEXT UNIQUE NOT NULL REFERENCES tasks(id),batch_id TEXT NOT NULL REFERENCES batches(id),question_id TEXT NOT NULL REFERENCES questions(id),question_version INTEGER NOT NULL,brand_id TEXT NOT NULL REFERENCES brands(id),platform TEXT NOT NULL,source_type TEXT NOT NULL CHECK(source_type IN ('client','api','import')),network_mode TEXT NOT NULL,locale TEXT NOT NULL,model TEXT NOT NULL,round INTEGER NOT NULL,observed_at TEXT NOT NULL,answer_text TEXT NOT NULL,search_requested TEXT NOT NULL,search_observed TEXT NOT NULL,evidence_url TEXT NOT NULL DEFAULT '',evidence_note TEXT NOT NULL DEFAULT '',receipt_hash TEXT NOT NULL,created_by TEXT NOT NULL REFERENCES users(id),created_at TEXT NOT NULL,FOREIGN KEY(question_id,question_version) REFERENCES question_versions(question_id,version));
CREATE TABLE IF NOT EXISTS evaluations(answer_id TEXT NOT NULL REFERENCES answers(id),version INTEGER NOT NULL,classification TEXT NOT NULL CHECK(classification IN ('none','neutral','positive','negative','unknown')),rank_applicable INTEGER NOT NULL,rank INTEGER,accuracy TEXT NOT NULL DEFAULT 'unknown',evidence TEXT NOT NULL,competitors TEXT NOT NULL DEFAULT '[]',reviewer_id TEXT NOT NULL REFERENCES users(id),created_at TEXT NOT NULL,PRIMARY KEY(answer_id,version));
CREATE TABLE IF NOT EXISTS citations(id TEXT PRIMARY KEY,answer_id TEXT NOT NULL REFERENCES answers(id),original_url TEXT NOT NULL,canonical_url TEXT NOT NULL,domain TEXT NOT NULL,title TEXT NOT NULL DEFAULT '',excerpt TEXT NOT NULL DEFAULT '',kind TEXT NOT NULL DEFAULT 'body',UNIQUE(answer_id,canonical_url));
CREATE TABLE IF NOT EXISTS opportunities(id TEXT PRIMARY KEY,brand_id TEXT NOT NULL REFERENCES brands(id),question_id TEXT NOT NULL REFERENCES questions(id),question_version INTEGER NOT NULL,answer_id TEXT NOT NULL REFERENCES answers(id),title TEXT NOT NULL,gap TEXT NOT NULL,score INTEGER NOT NULL CHECK(score BETWEEN 0 AND 10),status TEXT NOT NULL DEFAULT 'candidate',created_by TEXT NOT NULL REFERENCES users(id),created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_answers_brand_time ON answers(brand_id,observed_at);
CREATE INDEX IF NOT EXISTS idx_answers_group ON answers(question_id,question_version,platform,source_type,batch_id);
CREATE INDEX IF NOT EXISTS idx_citations_domain ON citations(domain);
CREATE TABLE IF NOT EXISTS research(id TEXT PRIMARY KEY,opportunity_id TEXT UNIQUE REFERENCES opportunities(id),summary TEXT NOT NULL,outline TEXT NOT NULL,materials TEXT NOT NULL,missing TEXT NOT NULL,created_by TEXT NOT NULL REFERENCES users(id),created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS topic_decisions(opportunity_id TEXT PRIMARY KEY REFERENCES opportunities(id),reason TEXT NOT NULL,actor_id TEXT NOT NULL REFERENCES users(id),updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS articles(id TEXT PRIMARY KEY,brand_id TEXT NOT NULL REFERENCES brands(id),research_id TEXT NOT NULL REFERENCES research(id),current_version INTEGER NOT NULL DEFAULT 1,parent_id TEXT REFERENCES articles(id),created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS article_versions(article_id TEXT NOT NULL REFERENCES articles(id),version INTEGER NOT NULL,title TEXT NOT NULL,body TEXT NOT NULL,fact_refs TEXT NOT NULL,source_refs TEXT NOT NULL,channel_note TEXT NOT NULL,content_hash TEXT NOT NULL,status TEXT NOT NULL,created_by TEXT NOT NULL REFERENCES users(id),created_at TEXT NOT NULL,PRIMARY KEY(article_id,version));
CREATE TABLE IF NOT EXISTS approvals(id TEXT PRIMARY KEY,article_id TEXT NOT NULL REFERENCES articles(id),version INTEGER NOT NULL,content_hash TEXT NOT NULL,channel_ids TEXT NOT NULL,decision TEXT NOT NULL,note TEXT NOT NULL,reviewer_id TEXT NOT NULL REFERENCES users(id),created_at TEXT NOT NULL,FOREIGN KEY(article_id,version) REFERENCES article_versions(article_id,version));
CREATE TABLE IF NOT EXISTS channels(id TEXT PRIMARY KEY,name TEXT NOT NULL,type TEXT NOT NULL,editor_url TEXT NOT NULL DEFAULT '',rules TEXT NOT NULL DEFAULT '',status TEXT NOT NULL,created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS devices(id TEXT PRIMARY KEY,name TEXT NOT NULL,type TEXT NOT NULL,capabilities TEXT NOT NULL,status TEXT NOT NULL,owner_note TEXT NOT NULL,created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY,channel_id TEXT NOT NULL REFERENCES channels(id),alias TEXT NOT NULL,owner_note TEXT NOT NULL,device_id TEXT REFERENCES devices(id),status TEXT NOT NULL,verified_at TEXT,created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS publications(id TEXT PRIMARY KEY,article_id TEXT NOT NULL REFERENCES articles(id),version INTEGER NOT NULL,channel_id TEXT NOT NULL REFERENCES channels(id),account_id TEXT NOT NULL REFERENCES accounts(id),task_id TEXT UNIQUE REFERENCES tasks(id),approval_id TEXT NOT NULL REFERENCES approvals(id),public_url TEXT NOT NULL DEFAULT '',receipt TEXT NOT NULL DEFAULT '',state TEXT NOT NULL,verification_note TEXT NOT NULL DEFAULT '',submitted_at TEXT,created_at TEXT NOT NULL,UNIQUE(article_id,version,channel_id,account_id),FOREIGN KEY(article_id,version) REFERENCES article_versions(article_id,version));
CREATE TABLE IF NOT EXISTS publication_checks(id TEXT PRIMARY KEY,publication_id TEXT NOT NULL REFERENCES publications(id),kind TEXT NOT NULL,state TEXT NOT NULL,method TEXT NOT NULL,evidence_url TEXT NOT NULL,note TEXT NOT NULL,checked_at TEXT NOT NULL,actor_id TEXT NOT NULL REFERENCES users(id));
CREATE TABLE IF NOT EXISTS campaigns(id TEXT PRIMARY KEY,publication_id TEXT NOT NULL REFERENCES publications(id),baseline_batch_id TEXT NOT NULL REFERENCES batches(id),retest_batch_id TEXT NOT NULL REFERENCES batches(id),scheduled_at TEXT NOT NULL,created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS inquiries(id TEXT PRIMARY KEY,brand_id TEXT NOT NULL REFERENCES brands(id),publication_id TEXT REFERENCES publications(id),source TEXT NOT NULL,need_text TEXT NOT NULL,evidence TEXT NOT NULL,validity TEXT NOT NULL,followup TEXT NOT NULL,owner_note TEXT NOT NULL,observed_at TEXT NOT NULL,created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS schedules(id TEXT PRIMARY KEY,title TEXT NOT NULL,config TEXT NOT NULL,question_versions TEXT NOT NULL,interval_days INTEGER NOT NULL,next_at TEXT NOT NULL,state TEXT NOT NULL,last_error TEXT NOT NULL DEFAULT '',created_by TEXT NOT NULL REFERENCES users(id),created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS intent_runs(id TEXT PRIMARY KEY,brand_id TEXT NOT NULL REFERENCES brands(id),profile TEXT NOT NULL,method TEXT NOT NULL CHECK(method IN ('ai','template')),model TEXT NOT NULL DEFAULT '',original_groups TEXT NOT NULL,groups_json TEXT NOT NULL,created_by TEXT NOT NULL REFERENCES users(id),created_at TEXT NOT NULL,updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS intent_candidates(id TEXT PRIMARY KEY,run_id TEXT NOT NULL REFERENCES intent_runs(id),text TEXT NOT NULL,persona TEXT NOT NULL,intent TEXT NOT NULL,stage TEXT NOT NULL,theme TEXT NOT NULL,source TEXT NOT NULL CHECK(source IN ('ai','template')),imported_question_id TEXT REFERENCES questions(id),created_at TEXT NOT NULL,updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS question_intent_metadata(question_id TEXT NOT NULL,version INTEGER NOT NULL,run_id TEXT NOT NULL REFERENCES intent_runs(id),candidate_id TEXT NOT NULL REFERENCES intent_candidates(id),source TEXT NOT NULL,persona TEXT NOT NULL,intent TEXT NOT NULL,profile TEXT NOT NULL,PRIMARY KEY(question_id,version),FOREIGN KEY(question_id,version) REFERENCES question_versions(question_id,version));
CREATE INDEX IF NOT EXISTS idx_intent_candidates_run ON intent_candidates(run_id);
-- F02 additive migration: old positional inserts and historical records stay valid.
CREATE TABLE IF NOT EXISTS intent_revisions(run_id TEXT NOT NULL REFERENCES intent_runs(id),revision INTEGER NOT NULL,slot_schema_version TEXT NOT NULL,profile_json TEXT NOT NULL,groups_json TEXT NOT NULL,rules_json TEXT NOT NULL,method TEXT NOT NULL,model TEXT NOT NULL,counts_json TEXT NOT NULL,created_by TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(run_id,revision));
CREATE TABLE IF NOT EXISTS intent_candidate_details(candidate_id TEXT PRIMARY KEY REFERENCES intent_candidates(id),revision INTEGER NOT NULL,original_text TEXT NOT NULL,provenance_json TEXT NOT NULL,edit_version INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS intent_candidate_edits(candidate_id TEXT NOT NULL REFERENCES intent_candidates(id),edit_version INTEGER NOT NULL,snapshot_json TEXT NOT NULL,actor_id TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(candidate_id,edit_version));
CREATE TABLE IF NOT EXISTS question_details(question_id TEXT NOT NULL,version INTEGER NOT NULL,scenario TEXT NOT NULL DEFAULT '',locale TEXT NOT NULL DEFAULT 'unknown',region TEXT NOT NULL DEFAULT 'unknown',customer_level TEXT NOT NULL DEFAULT '',provenance_json TEXT NOT NULL DEFAULT '{}',PRIMARY KEY(question_id,version),FOREIGN KEY(question_id,version) REFERENCES question_versions(question_id,version));
CREATE TABLE IF NOT EXISTS sampling_previews(id TEXT PRIMARY KEY,brand_id TEXT NOT NULL REFERENCES brands(id),config_json TEXT NOT NULL,versions_json TEXT NOT NULL,created_by TEXT NOT NULL,created_at TEXT NOT NULL,batch_id TEXT REFERENCES batches(id));
CREATE INDEX IF NOT EXISTS idx_questions_brand_status ON questions(brand_id,status,created_at);
CREATE INDEX IF NOT EXISTS idx_intent_runs_brand ON intent_runs(brand_id,created_at);

-- Scenario-to-content increment. Historical intent source contracts remain readable.
CREATE TABLE IF NOT EXISTS intent_term_suggestions(id TEXT PRIMARY KEY,brand_id TEXT NOT NULL REFERENCES brands(id),input_json TEXT NOT NULL,groups_json TEXT NOT NULL,model TEXT NOT NULL,created_by TEXT NOT NULL REFERENCES users(id),created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS content_briefs(id TEXT PRIMARY KEY,brand_id TEXT NOT NULL REFERENCES brands(id),question_id TEXT NOT NULL,question_version INTEGER NOT NULL,question_snapshot TEXT NOT NULL,genre TEXT NOT NULL,audience TEXT NOT NULL DEFAULT '',scenario TEXT NOT NULL DEFAULT '',intent TEXT NOT NULL DEFAULT '',status TEXT NOT NULL DEFAULT 'prepared',model TEXT NOT NULL DEFAULT '',article_id TEXT REFERENCES articles(id),task_id TEXT REFERENCES tasks(id),idem_key TEXT UNIQUE NOT NULL,created_by TEXT NOT NULL REFERENCES users(id),created_at TEXT NOT NULL,updated_at TEXT NOT NULL,FOREIGN KEY(question_id,question_version) REFERENCES question_versions(question_id,version));
CREATE TABLE IF NOT EXISTS research_briefs(research_id TEXT PRIMARY KEY REFERENCES research(id),brief_id TEXT UNIQUE NOT NULL REFERENCES content_briefs(id));
CREATE INDEX IF NOT EXISTS idx_briefs_question ON content_briefs(question_id,question_version);

-- Internal automatic-monitor queue. Real provider execution is NOT enabled.
CREATE TABLE IF NOT EXISTS auto_monitor_runs (
 id TEXT PRIMARY KEY, snapshot_hash TEXT NOT NULL, platform TEXT NOT NULL,
 environment TEXT NOT NULL CHECK(environment IN ('real_queue','TEST')),
 created_by TEXT NOT NULL, created_at TEXT NOT NULL, canceled_at TEXT
);
CREATE TABLE IF NOT EXISTS auto_monitor_units (
 id TEXT PRIMARY KEY, run_id TEXT NOT NULL REFERENCES auto_monitor_runs(id),
 question_id TEXT NOT NULL, question_version INTEGER NOT NULL, question_text TEXT NOT NULL,
 brand_id TEXT NOT NULL, brand_name TEXT NOT NULL, question_kind TEXT NOT NULL,
 unit_index INTEGER NOT NULL, state TEXT NOT NULL CHECK(state IN ('blocked_authorization','queued','running','review_required','succeeded','failed','canceled')),
 receipt_json TEXT, evaluation_json TEXT, error_message TEXT NOT NULL DEFAULT '',
 updated_at TEXT NOT NULL, UNIQUE(run_id,question_id,question_version)
);
CREATE INDEX IF NOT EXISTS auto_monitor_units_run ON auto_monitor_units(run_id,state,unit_index);
CREATE TABLE IF NOT EXISTS auto_monitor_events (
 id TEXT PRIMARY KEY,run_id TEXT NOT NULL REFERENCES auto_monitor_runs(id),unit_id TEXT,
 actor_id TEXT NOT NULL,event TEXT NOT NULL,detail TEXT NOT NULL,created_at TEXT NOT NULL
);

-- Recoverable removal; historical question versions and references remain intact.
CREATE TABLE IF NOT EXISTS question_deletions(question_id TEXT PRIMARY KEY REFERENCES questions(id),deleted_at TEXT NOT NULL,deleted_by TEXT NOT NULL REFERENCES users(id));

-- Same-computer WorkBuddy file queue, independently durable from filesystem delivery.
CREATE TABLE IF NOT EXISTS workbuddy_jobs(
 id TEXT PRIMARY KEY,task_id TEXT UNIQUE NOT NULL REFERENCES tasks(id),kind TEXT NOT NULL,
 directory TEXT NOT NULL,actor_id TEXT NOT NULL REFERENCES users(id),state TEXT NOT NULL,
 input_hash TEXT NOT NULL,envelope_json TEXT NOT NULL,model TEXT NOT NULL,error TEXT NOT NULL,
 claim_token TEXT,claimed_at TEXT,result_json TEXT,completed_at TEXT,created_at TEXT NOT NULL,updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_workbuddy_jobs_state ON workbuddy_jobs(directory,state);
-- Stable identity for relocating a local queue with its database; paths are runtime metadata.
CREATE TABLE IF NOT EXISTS local_executor_queues(id TEXT PRIMARY KEY,directory TEXT UNIQUE NOT NULL);
CREATE TABLE IF NOT EXISTS local_executor_settings(queue_id TEXT PRIMARY KEY REFERENCES local_executor_queues(id),executor TEXT NOT NULL);

-- Immutable writing configurations; activation only affects newly prepared tasks.
CREATE TABLE IF NOT EXISTS writing_template_versions(
 id TEXT NOT NULL,version TEXT NOT NULL,config_json TEXT NOT NULL,created_by TEXT NOT NULL REFERENCES users(id),created_at TEXT NOT NULL,PRIMARY KEY(id,version)
);
CREATE TABLE IF NOT EXISTS writing_template_active(singleton INTEGER PRIMARY KEY CHECK(singleton=1),id TEXT NOT NULL,version TEXT NOT NULL);
CREATE TRIGGER IF NOT EXISTS writing_template_no_update BEFORE UPDATE ON writing_template_versions BEGIN SELECT RAISE(ABORT,'writing template versions are immutable'); END;
CREATE TRIGGER IF NOT EXISTS writing_template_no_delete BEFORE DELETE ON writing_template_versions BEGIN SELECT RAISE(ABORT,'writing template versions are immutable'); END;

-- Local MD sources used by a specific article version. Never treated as public URLs.
CREATE TABLE IF NOT EXISTS article_knowledge_sources(
 article_id TEXT NOT NULL,version INTEGER NOT NULL,knowledge_id TEXT NOT NULL,name TEXT NOT NULL,file TEXT NOT NULL,hash TEXT NOT NULL,content TEXT NOT NULL,
 PRIMARY KEY(article_id,version,knowledge_id),FOREIGN KEY(article_id,version) REFERENCES article_versions(article_id,version)
);

-- Local weekly writing; each schedule gets one batch per Monday-based week.
CREATE TABLE IF NOT EXISTS weekly_writing_config(singleton INTEGER PRIMARY KEY CHECK(singleton=1),config_json TEXT NOT NULL,updated_by TEXT NOT NULL REFERENCES users(id),updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS weekly_writing_schedules(id TEXT PRIMARY KEY,config_json TEXT NOT NULL,updated_by TEXT NOT NULL REFERENCES users(id),updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS weekly_writing_batches(id TEXT PRIMARY KEY,schedule_id TEXT NOT NULL DEFAULT 'default',week_date TEXT NOT NULL,timezone TEXT NOT NULL,config_json TEXT NOT NULL,created_by TEXT NOT NULL REFERENCES users(id),state TEXT NOT NULL,created_at TEXT NOT NULL,UNIQUE(schedule_id,week_date));
CREATE TABLE IF NOT EXISTS weekly_writing_units(batch_id TEXT NOT NULL REFERENCES weekly_writing_batches(id),question_id TEXT NOT NULL REFERENCES questions(id),question_version INTEGER NOT NULL,snapshot_json TEXT NOT NULL,state TEXT NOT NULL,brief_id TEXT REFERENCES content_briefs(id),task_id TEXT REFERENCES tasks(id),job_id TEXT REFERENCES workbuddy_jobs(id),error TEXT NOT NULL DEFAULT '',PRIMARY KEY(batch_id,question_id));

-- Native editorial workflows reuse the task runner; proposals are adopted into existing business modules.
CREATE TABLE IF NOT EXISTS editorial_requests(id TEXT PRIMARY KEY,kind TEXT NOT NULL,brand_id TEXT NOT NULL REFERENCES brands(id),task_id TEXT UNIQUE NOT NULL REFERENCES tasks(id),article_id TEXT REFERENCES articles(id),article_version INTEGER,research_id TEXT REFERENCES research(id),request_hash TEXT NOT NULL,adopted_json TEXT NOT NULL DEFAULT '{}',created_by TEXT NOT NULL REFERENCES users(id),created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS brand_editorial_profiles(brand_id TEXT PRIMARY KEY REFERENCES brands(id),version INTEGER NOT NULL,faq_json TEXT NOT NULL DEFAULT '[]',prohibited_json TEXT NOT NULL DEFAULT '[]',updated_by TEXT NOT NULL REFERENCES users(id),updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS question_genres(question_id TEXT,version INTEGER,genre TEXT NOT NULL,PRIMARY KEY(question_id,version),FOREIGN KEY(question_id,version) REFERENCES question_versions(question_id,version));

-- Performance indexes for hot queries.
CREATE INDEX IF NOT EXISTS idx_tasks_ref_kind ON tasks(business_ref,kind);
CREATE INDEX IF NOT EXISTS idx_tasks_due ON tasks(due_at);
CREATE INDEX IF NOT EXISTS idx_publications_url_state ON publications(public_url,state);
CREATE INDEX IF NOT EXISTS idx_attempts_task ON attempts(task_id);
CREATE INDEX IF NOT EXISTS idx_auto_monitor_events_run ON auto_monitor_events(run_id);

-- Lightweight collaborative published URL registry for automated/weekly workflows.
CREATE TABLE IF NOT EXISTS published_urls(
 id TEXT PRIMARY KEY,
 brand_id TEXT NOT NULL REFERENCES brands(id),
 question_id TEXT REFERENCES questions(id),
 task_id TEXT REFERENCES tasks(id),
 article_id TEXT REFERENCES articles(id),
 title TEXT NOT NULL DEFAULT '',
 channel TEXT NOT NULL DEFAULT '',
 public_url TEXT NOT NULL,
 canonical_url TEXT UNIQUE NOT NULL,
 source TEXT NOT NULL DEFAULT 'workbuddy',
 published_at TEXT NOT NULL,
 created_by TEXT NOT NULL REFERENCES users(id),
 created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_published_urls_brand ON published_urls(brand_id,published_at);

-- Private connection settings stay out of task snapshots and brand responses.
CREATE TABLE IF NOT EXISTS brand_feishu (
 brand_id TEXT PRIMARY KEY REFERENCES brands(id) ON DELETE CASCADE,
 app_id TEXT NOT NULL, secret TEXT NOT NULL, doc TEXT NOT NULL,
 revision TEXT NOT NULL, title TEXT NOT NULL, content TEXT NOT NULL, checked TEXT NOT NULL,
 failed INTEGER NOT NULL DEFAULT 0
);

-- Draft deliveries are separate from public URLs and publication metrics.
CREATE TABLE IF NOT EXISTS media_targets(
 id TEXT PRIMARY KEY, brand_id TEXT NOT NULL, account_id TEXT NOT NULL, channel_id TEXT NOT NULL,
 platform TEXT NOT NULL, identity TEXT NOT NULL, username TEXT NOT NULL, automatic INTEGER NOT NULL,
 UNIQUE(brand_id,account_id), UNIQUE(brand_id,platform,identity)
);
CREATE TABLE IF NOT EXISTS media_drafts(
 id TEXT PRIMARY KEY, brand_id TEXT NOT NULL, source_id TEXT NOT NULL, revision TEXT NOT NULL,
 title TEXT NOT NULL, target_id TEXT NOT NULL, platform TEXT NOT NULL, username TEXT NOT NULL,
 state TEXT NOT NULL, due_at TEXT NOT NULL, reason TEXT DEFAULT '', edit_url TEXT DEFAULT '',
 UNIQUE(source_id,revision,target_id)
);
CREATE INDEX IF NOT EXISTS media_due ON media_drafts(state,due_at);

CREATE TABLE IF NOT EXISTS markdown_drafts(
 id TEXT PRIMARY KEY, brand_id TEXT NOT NULL REFERENCES brands(id), filename TEXT NOT NULL,
 title TEXT NOT NULL, body TEXT NOT NULL, revision TEXT NOT NULL, covers TEXT NOT NULL,
 updated_at TEXT NOT NULL, UNIQUE(brand_id,filename)
);
CREATE TABLE IF NOT EXISTS markdown_images(
 draft_id TEXT NOT NULL REFERENCES markdown_drafts(id) ON DELETE CASCADE,
 name TEXT NOT NULL, bytes BLOB NOT NULL, PRIMARY KEY(draft_id,name)
);

-- Scheduler accounting is independent of prompts, credentials and publication jobs.
CREATE TABLE IF NOT EXISTS scheduler_config(
 singleton INTEGER PRIMARY KEY CHECK(singleton=1), total_limit INTEGER NOT NULL,
 model_limit INTEGER NOT NULL, daily_limit INTEGER NOT NULL, cooldown_seconds INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS scheduler_models(
 provider TEXT NOT NULL,model TEXT NOT NULL,day TEXT NOT NULL,used INTEGER NOT NULL DEFAULT 0,
 until_ms INTEGER NOT NULL DEFAULT 0,streak INTEGER NOT NULL DEFAULT 0,throttled INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(provider,model)
);
CREATE TABLE IF NOT EXISTS brand_images(
 id TEXT PRIMARY KEY,brand_id TEXT NOT NULL REFERENCES brands(id),name TEXT NOT NULL,
 tags TEXT NOT NULL,alt TEXT NOT NULL,source TEXT NOT NULL,mime TEXT NOT NULL,
 digest TEXT NOT NULL,bytes BLOB NOT NULL,active INTEGER NOT NULL,created_at TEXT NOT NULL,
 created_by TEXT NOT NULL REFERENCES users(id),UNIQUE(brand_id,digest)
);
CREATE TABLE IF NOT EXISTS image_preferences(
 brand_id TEXT PRIMARY KEY REFERENCES brands(id) ON DELETE CASCADE,
 auto_insert INTEGER NOT NULL,max_count INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS scheduler_limits(
 provider TEXT NOT NULL,model TEXT NOT NULL,daily_limit INTEGER NOT NULL,
 PRIMARY KEY(provider,model)
);
