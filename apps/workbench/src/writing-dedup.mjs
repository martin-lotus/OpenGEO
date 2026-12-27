// Prevent overlapping pending writes for the same question, not repeat writing
// over time. Historical articles and already handed-off jobs are not conflicts.
export function writingConflict(s,questionId,{excludeTaskId='',startedOnly=false,dispatchedOnly=false}={}){
 if(!questionId)return null;
 const currentVersion=s.get('SELECT current_version FROM questions WHERE id=?',questionId)?.current_version;
 const rows=s.all(`SELECT t.*,b.id AS brief_id,b.article_id,j.id AS job_id,j.state AS job_state,j.claimed_at,j.completed_at,
  COALESCE(b.question_version,json_extract(t.input_json,'$.question_version')) AS snapshot_version
  FROM tasks t LEFT JOIN content_briefs b ON b.task_id=t.id LEFT JOIN workbuddy_jobs j ON j.task_id=t.id
  WHERE t.kind='draft' AND t.id<>? AND t.id IN (
   SELECT task_id FROM content_briefs WHERE question_id=?
   UNION SELECT id FROM tasks WHERE kind='draft' AND json_extract(input_json,'$.question_id')=?
  )
  ORDER BY t.created_at,t.id`,excludeTaskId,questionId,questionId);
 for(const t of rows){
  if(t.state==='running'||t.job_state==='running')return t;
  if(currentVersion&&t.snapshot_version&&t.snapshot_version!==currentVersion)continue;
  if(!startedOnly&&['planned','queued','assigned'].includes(t.state)&&
     (!dispatchedOnly||['ready','preparing'].includes(t.job_state))&&
     (!t.job_id||['ready','preparing'].includes(t.job_state)))return t;
 }
 return null;
}
