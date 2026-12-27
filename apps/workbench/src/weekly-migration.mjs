export function migrateWeeklyBatches(db){
 const hasSchedule=()=>db.prepare('PRAGMA table_info(weekly_writing_batches)').all().some(c=>c.name==='schedule_id');
 if(hasSchedule())return;
 db.exec('PRAGMA foreign_keys=OFF');
 try{
  db.exec('BEGIN IMMEDIATE');
  try{
   if(!hasSchedule())db.exec(`
    CREATE TABLE weekly_writing_batches_v2(id TEXT PRIMARY KEY,schedule_id TEXT NOT NULL DEFAULT 'default',week_date TEXT NOT NULL,timezone TEXT NOT NULL,config_json TEXT NOT NULL,created_by TEXT NOT NULL REFERENCES users(id),state TEXT NOT NULL,created_at TEXT NOT NULL,UNIQUE(schedule_id,week_date));
    INSERT INTO weekly_writing_batches_v2(id,week_date,timezone,config_json,created_by,state,created_at)
     SELECT id,week_date,timezone,config_json,created_by,state,created_at FROM weekly_writing_batches;
    DROP TABLE weekly_writing_batches;
    ALTER TABLE weekly_writing_batches_v2 RENAME TO weekly_writing_batches;
   `);
   if(db.prepare('PRAGMA foreign_key_check(weekly_writing_units)').get())throw Error('Weekly batch migration foreign key check failed');
   db.exec('COMMIT');
  }catch(error){db.exec('ROLLBACK');throw error;}
 }finally{db.exec('PRAGMA foreign_keys=ON');}
}
